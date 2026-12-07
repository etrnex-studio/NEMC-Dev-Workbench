/** 编辑器文件会话表与撤销栈：按规范化路径去重、每会话独立串行锁，支持多项目并行编辑。 */
import { randomBytes } from 'node:crypto'
import { basename, resolve } from 'node:path'
import type {
  EditorCheckpointSummary,
  EditorDesignMockup,
  EditorDesignMockupSummary,
  EditorTabSummary,
  StudioEditorKind
} from '../../../../shared/dto/studio-editor'

const MAX_HISTORY = 50
const MAX_HISTORY_CHARS = 4_000_000
const MIN_HISTORY_KEEP = 5
const MAX_CHECKPOINTS = 20
const MAX_CHECKPOINT_CHARS = 4_000_000
const MAX_MOCKUPS = 12

interface HistoryEntry {
  readonly text: string
  readonly selectedPath: string | null
}

interface EditorCheckpoint {
  readonly id: string
  readonly label: string
  readonly createdAt: number
  readonly text: string
  readonly selectedPath: string | null
}

interface EditorDraftState {
  readonly id: string
  readonly label: string
  readonly createdAt: number
  readonly baseText: string
  text: string
  selectedPath: string | null
}

export interface CachedControlRender {
  readonly dataUrl: string
  readonly labelsHtml: string
  readonly naturalWidth: number
  readonly naturalHeight: number
}

export interface EditorSession {
  readonly tabId: string
  readonly pathKey: string
  readonly kind: StudioEditorKind
  readonly projectId: string
  readonly projectName: string
  readonly packRoot: string
  readonly filePath: string
  readonly relativePath: string
  readonly title: string
  savedText: string
  currentText: string
  selectedPath: string | null
  lastViewport?: { readonly width: number; readonly height: number }
  externalChanged: boolean
  draft: EditorDraftState | null
  readonly undoStack: HistoryEntry[]
  readonly redoStack: HistoryEntry[]
  readonly checkpoints: EditorCheckpoint[]
  readonly mockups: EditorDesignMockup[]
}

interface OpenSessionInput {
  readonly kind: StudioEditorKind
  readonly projectId: string
  readonly projectName: string
  readonly packRoot: string
  readonly filePath: string
  readonly relativePath: string
  readonly text: string
}

export interface SessionRegistry {
  openOrGet(input: OpenSessionInput): EditorSession
  get(tabId: string): EditorSession | undefined
  findByFile(filePath: string): EditorSession | undefined
  all(): readonly EditorSession[]
  remove(tabId: string): boolean
  pushSnapshot(tabId: string, nextText: string, nextSelected: string | null): EditorSession | null
  undo(tabId: string): EditorSession | null
  redo(tabId: string): EditorSession | null
  markSaved(tabId: string, text: string): void
  reloadText(tabId: string, text: string): void
  markExternalChange(filePath: string): EditorSession | null
  createCheckpoint(tabId: string, label?: string): EditorCheckpointSummary | null
  listCheckpoints(tabId: string): readonly EditorCheckpointSummary[]
  restoreCheckpoint(tabId: string, checkpointId: string): EditorSession | null
  ensureDraft(tabId: string, label?: string): EditorDraftState | null
  updateDraft(tabId: string, nextText: string, nextSelected: string | null): EditorDraftState | null
  applyDraft(tabId: string): EditorSession | null
  discardDraft(tabId: string): boolean
  upsertMockup(tabId: string, mockup: EditorDesignMockup): EditorDesignMockup | null
  listMockups(tabId: string): readonly EditorDesignMockupSummary[]
  getMockup(tabId: string, mockupId: string): EditorDesignMockup | null
  deleteMockup(tabId: string, mockupId: string): boolean
  summaryOf(session: EditorSession): EditorTabSummary
  serial<T>(tabId: string, task: () => Promise<T>): Promise<T>
}

export function normalizePathKey(filePath: string): string {
  const abs = resolve(filePath)
  return process.platform === 'win32' ? abs.toLowerCase() : abs
}

function createSessionRecord(input: OpenSessionInput, pathKey: string): EditorSession {
  return {
    tabId: `et_${randomBytes(5).toString('hex')}`,
    pathKey,
    kind: input.kind,
    projectId: input.projectId,
    projectName: input.projectName,
    packRoot: input.packRoot,
    filePath: resolve(input.filePath),
    relativePath: input.relativePath,
    title: basename(input.filePath),
    savedText: input.text,
    currentText: input.text,
    selectedPath: null,
    externalChanged: false,
    draft: null,
    undoStack: [],
    redoStack: [],
    checkpoints: [],
    mockups: []
  }
}

function summaryOfSession(s: EditorSession): EditorTabSummary {
  return {
    tabId: s.tabId,
    kind: s.kind,
    projectId: s.projectId,
    projectName: s.projectName,
    filePath: s.filePath,
    relativePath: s.relativePath,
    title: s.title,
    dirty: s.currentText !== s.savedText,
    externalChanged: s.externalChanged,
    canUndo: s.undoStack.length > 0,
    canRedo: s.redoStack.length > 0,
    undoCount: s.undoStack.length,
    hasDraft: s.draft !== null,
    draftLabel: s.draft?.label ?? null
  }
}

function stepHistory(s: EditorSession | undefined, dir: 'undo' | 'redo'): EditorSession | null {
  const from = dir === 'undo' ? s?.undoStack : s?.redoStack
  const to = dir === 'undo' ? s?.redoStack : s?.undoStack
  const target = from?.pop()
  if (!s || !to || !target) return null
  to.push({ text: s.currentText, selectedPath: s.selectedPath })
  s.currentText = target.text
  s.selectedPath = target.selectedPath
  return s
}

function pushToSession(
  s: EditorSession | undefined,
  nextText: string,
  nextSelected: string | null
): EditorSession | null {
  if (!s) return null
  s.undoStack.push({ text: s.currentText, selectedPath: s.selectedPath })
  while (s.undoStack.length > MAX_HISTORY) s.undoStack.shift()
  let totalChars = s.undoStack.reduce((sum, entry) => sum + entry.text.length, 0)
  while (s.undoStack.length > MIN_HISTORY_KEEP && totalChars > MAX_HISTORY_CHARS) {
    totalChars -= s.undoStack.shift()?.text.length ?? 0
  }
  s.redoStack.length = 0
  s.currentText = nextText
  s.selectedPath = nextSelected
  return s
}

function resetSessionText(s: EditorSession | undefined, text: string, clearHistory: boolean): void {
  if (!s) return
  s.savedText = text
  s.currentText = text
  s.externalChanged = false
  if (clearHistory) {
    s.undoStack.length = 0
    s.redoStack.length = 0
    s.draft = null
  }
}

function ensureSessionDraft(s: EditorSession | undefined, label?: string): EditorDraftState | null {
  if (!s) return null
  if (!s.draft) {
    s.draft = {
      id: `dr_${randomBytes(4).toString('hex')}`,
      label: label?.trim() || 'Agent Draft',
      createdAt: Date.now(),
      baseText: s.currentText,
      text: s.currentText,
      selectedPath: s.selectedPath
    }
  }
  return s.draft
}

function updateSessionDraft(
  s: EditorSession | undefined,
  nextText: string,
  nextSelected: string | null
): EditorDraftState | null {
  const draft = ensureSessionDraft(s)
  if (!draft) return null
  draft.text = nextText
  draft.selectedPath = nextSelected
  return draft
}

function applySessionDraft(s: EditorSession | undefined): EditorSession | null {
  if (!s?.draft) return null
  const { text, selectedPath } = s.draft
  s.draft = null
  return pushToSession(s, text, selectedPath)
}

function discardSessionDraft(s: EditorSession | undefined): boolean {
  if (!s?.draft) return false
  s.draft = null
  return true
}

function summarizeMockup(m: EditorDesignMockup): EditorDesignMockupSummary {
  return {
    id: m.id,
    tabId: m.tabId,
    variantId: m.variantId,
    title: m.title,
    width: m.width,
    height: m.height,
    notes: m.notes,
    controlCount: m.controlCount,
    packAssetCount: m.packAssetCount,
    warningCount: m.warningCount,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt
  }
}

function upsertSessionMockup(
  s: EditorSession | undefined,
  mockup: EditorDesignMockup
): EditorDesignMockup | null {
  if (!s) return null
  const idx = s.mockups.findIndex((m) => m.variantId === mockup.variantId)
  const prev = idx >= 0 ? s.mockups[idx] : undefined
  if (prev) {
    const merged: EditorDesignMockup = { ...mockup, id: prev.id, createdAt: prev.createdAt }
    s.mockups[idx] = merged
    return merged
  }
  s.mockups.push(mockup)
  while (s.mockups.length > MAX_MOCKUPS) s.mockups.shift()
  return mockup
}

function deleteSessionMockup(s: EditorSession | undefined, mockupId: string): boolean {
  if (!s) return false
  const idx = s.mockups.findIndex((m) => m.id === mockupId)
  if (idx < 0) return false
  s.mockups.splice(idx, 1)
  return true
}

function addCheckpoint(
  s: EditorSession | undefined,
  label?: string
): EditorCheckpointSummary | null {
  if (!s) return null
  const cp: EditorCheckpoint = {
    id: `cp_${randomBytes(4).toString('hex')}`,
    label: label?.trim() || `checkpoint-${s.checkpoints.length + 1}`,
    createdAt: Date.now(),
    text: s.currentText,
    selectedPath: s.selectedPath
  }
  s.checkpoints.push(cp)
  while (s.checkpoints.length > MAX_CHECKPOINTS) s.checkpoints.shift()
  let totalChars = s.checkpoints.reduce((sum, entry) => sum + entry.text.length, 0)
  while (s.checkpoints.length > 1 && totalChars > MAX_CHECKPOINT_CHARS) {
    totalChars -= s.checkpoints.shift()?.text.length ?? 0
  }
  return { id: cp.id, label: cp.label, createdAt: cp.createdAt }
}

function rollbackToCheckpoint(
  s: EditorSession | undefined,
  checkpointId: string
): EditorSession | null {
  if (!s) return null
  const target = s.checkpoints.find((c) => c.id === checkpointId)
  if (!target) return null
  return pushToSession(s, target.text, target.selectedPath)
}

function listCheckpointsOf(s: EditorSession | undefined): readonly EditorCheckpointSummary[] {
  return (s?.checkpoints ?? []).map(({ id, label, createdAt }) => ({ id, label, createdAt }))
}

function enqueueSerial<T>(
  queues: Map<string, Promise<unknown>>,
  tabId: string,
  task: () => Promise<T>
): Promise<T> {
  const prev = queues.get(tabId) ?? Promise.resolve()
  const next = prev.then(task, task)
  queues.set(
    tabId,
    next.then(
      () => undefined,
      () => undefined
    )
  )
  return next
}

export function createSessionRegistry(): SessionRegistry {
  const byId = new Map<string, EditorSession>()
  const byPath = new Map<string, string>()
  const queues = new Map<string, Promise<unknown>>()

  const findByFile = (filePath: string): EditorSession | undefined => {
    const id = byPath.get(normalizePathKey(filePath))
    return id ? byId.get(id) : undefined
  }

  return {
    openOrGet(input) {
      const existing = findByFile(input.filePath)
      if (existing) return existing
      const pathKey = normalizePathKey(input.filePath)
      const session = createSessionRecord(input, pathKey)
      byId.set(session.tabId, session)
      byPath.set(pathKey, session.tabId)
      return session
    },
    get: (tabId) => byId.get(tabId),
    findByFile,
    all: () => [...byId.values()],
    remove(tabId) {
      const s = byId.get(tabId)
      if (!s) return false
      byId.delete(tabId)
      byPath.delete(s.pathKey)
      queues.delete(tabId)
      return true
    },
    pushSnapshot: (tabId, nextText, nextSelected) =>
      pushToSession(byId.get(tabId), nextText, nextSelected),
    undo: (tabId) => stepHistory(byId.get(tabId), 'undo'),
    redo: (tabId) => stepHistory(byId.get(tabId), 'redo'),
    markSaved: (tabId, text) => resetSessionText(byId.get(tabId), text, false),
    reloadText: (tabId, text) => resetSessionText(byId.get(tabId), text, true),
    markExternalChange(filePath) {
      const s = findByFile(filePath)
      if (!s) return null
      s.externalChanged = true
      return s
    },
    createCheckpoint: (tabId, label) => addCheckpoint(byId.get(tabId), label),
    listCheckpoints: (tabId) => listCheckpointsOf(byId.get(tabId)),
    restoreCheckpoint: (tabId, checkpointId) => rollbackToCheckpoint(byId.get(tabId), checkpointId),
    ensureDraft: (tabId, label) => ensureSessionDraft(byId.get(tabId), label),
    updateDraft: (tabId, nextText, nextSelected) =>
      updateSessionDraft(byId.get(tabId), nextText, nextSelected),
    applyDraft: (tabId) => applySessionDraft(byId.get(tabId)),
    discardDraft: (tabId) => discardSessionDraft(byId.get(tabId)),
    upsertMockup: (tabId, mockup) => upsertSessionMockup(byId.get(tabId), mockup),
    listMockups: (tabId) => (byId.get(tabId)?.mockups ?? []).map(summarizeMockup),
    getMockup: (tabId, mockupId) => byId.get(tabId)?.mockups.find((m) => m.id === mockupId) ?? null,
    deleteMockup: (tabId, mockupId) => deleteSessionMockup(byId.get(tabId), mockupId),
    summaryOf: summaryOfSession,
    serial: (tabId, task) => enqueueSerial(queues, tabId, task)
  }
}
