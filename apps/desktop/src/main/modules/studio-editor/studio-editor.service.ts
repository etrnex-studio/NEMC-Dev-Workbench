/** studio-editor 用例编排：多窗口合页分页、离线渲染、节点树编辑、独立草稿提案、撤销重做与原子保存。 */
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type {
  EditorCheckpointSummary,
  EditorCloseDecision,
  EditorDesignAssetsResult,
  EditorDesignMockup,
  EditorDesignMockupSummary,
  EditorDraftPreviewResult,
  EditorSessionOverview,
  EditorWindowState,
  InspectedSourceNode,
  JsonUiBatchResult,
  JsonUiMutationInput,
  JsonUiNodePreviewView,
  JsonUiSceneView,
  JsonUiScreenshotResult,
  StudioFontBundle,
  StudioGlyphSheetAsset,
  StudioTextureAsset
} from '../../../shared/dto/studio-editor'
import {
  readGlyphSheets,
  readProjectTextures,
  scanProjectFonts,
  type UiStarterTemplate
} from './assets'
import {
  deleteMockupOp,
  getMockupOp,
  listDesignAssetsOp,
  listMockupsOp,
  upsertMockupOp,
  type MockupUpsertInput
} from './mockup'
import {
  applyDraftOp,
  batchMutateSessionOp,
  broadcastAllWindows,
  cleanupOrphanSessions,
  createCheckpointOp,
  createSessionRegistry,
  discardDraftOp,
  draftPreviewOp,
  getCachedDevPackPath,
  inspectSourceNodeOp,
  listCheckpointsOp,
  listSessionsOp,
  mutateSessionOp,
  mutateSourceFileOp,
  normalizePathKey,
  previewNodeOp,
  reloadSessionOp,
  renderSessionView,
  restoreCheckpointOp,
  saveDetachedDirtySources,
  saveHostSessionOp,
  saveSourceFileOp,
  screenshotSessionOp,
  stepHistoryOp,
  type EditorRuntimeContext,
  type EditorSession,
  type RenderQuery
} from './sessions'
import type { StudioEditorDeps } from './studio-editor.ports'
import {
  confirmCloseWindowOp,
  createWindowOps,
  createWindowRegistry,
  projectFileActionOp
} from './windows'

export interface StudioEditorService {
  openProject(input: {
    readonly projectId: string
    readonly filePath?: string
  }): Promise<Result<{ readonly windowId: string; readonly tabId: string | null }>>
  windowState(windowId: string): Promise<Result<EditorWindowState>>
  openFile(input: {
    readonly windowId: string
    readonly projectId: string
    readonly filePath: string
    readonly initialSelectedPath?: string
  }): Promise<Result<{ readonly windowId: string; readonly tabId: string }>>
  createUiFile(input: {
    readonly windowId: string
    readonly projectId: string
    readonly packRoot: string
    readonly fileName: string
    readonly namespace: string
    readonly template?: UiStarterTemplate
  }): Promise<Result<{ readonly windowId: string; readonly tabId: string }>>
  createProjectFile(input: {
    readonly projectId: string
    readonly kind: 'json_config' | 'python_script'
    readonly fileName: string
  }): Promise<Result<{ readonly filePath: string; readonly relativePath: string }>>
  activateTab(windowId: string, tabId: string | null): Promise<Result<EditorWindowState>>
  closeTab(input: {
    readonly windowId: string
    readonly tabId: string
    readonly force?: boolean
  }): Promise<Result<EditorWindowState>>
  detachTab(
    windowId: string,
    tabId: string
  ): Promise<Result<{ readonly newWindowId: string; readonly tabId: string }>>
  mergeTab(input: {
    readonly fromWindowId: string
    readonly toWindowId: string
    readonly tabId: string
  }): Promise<Result<EditorWindowState>>
  renderJsonUi(query: RenderQuery): Promise<Result<JsonUiSceneView>>
  previewJsonUiNode(
    query: RenderQuery & { readonly nodePath: string }
  ): Promise<Result<JsonUiNodePreviewView>>
  mutateJsonUi(
    input: RenderQuery & {
      readonly mutation: JsonUiMutationInput
      readonly targetFile?: string
      readonly notifyRenderer?: boolean
    }
  ): Promise<Result<JsonUiSceneView>>
  batchMutateJsonUi(
    input: RenderQuery & {
      readonly mutations: readonly JsonUiMutationInput[]
      readonly notifyRenderer?: boolean
    }
  ): Promise<Result<JsonUiBatchResult>>
  screenshotJsonUi(query: RenderQuery): Promise<Result<JsonUiScreenshotResult>>
  draftPreview(query: RenderQuery): Promise<Result<EditorDraftPreviewResult>>
  draftApply(
    input: RenderQuery & { readonly notifyRenderer?: boolean }
  ): Promise<Result<JsonUiSceneView>>
  draftDiscard(input: {
    readonly tabId: string
    readonly notifyRenderer?: boolean
  }): Promise<Result<{ readonly tabId: string; readonly discarded: boolean }>>
  mockupUpsert(input: MockupUpsertInput): Promise<Result<EditorDesignMockup>>
  mockupList(tabId: string): Promise<Result<readonly EditorDesignMockupSummary[]>>
  mockupGet(input: {
    readonly tabId: string
    readonly mockupId: string
  }): Promise<Result<EditorDesignMockup>>
  mockupDelete(input: {
    readonly tabId: string
    readonly mockupId: string
  }): Promise<Result<{ readonly tabId: string; readonly deleted: boolean }>>
  designAssets(input: {
    readonly tabId: string
    readonly query?: string
    readonly kind?: 'all' | 'textures' | 'controls'
    readonly limit?: number
  }): Promise<Result<EditorDesignAssetsResult>>
  listSessions(): EditorSessionOverview
  createCheckpoint(input: {
    readonly tabId: string
    readonly label?: string
  }): Promise<Result<EditorCheckpointSummary>>
  listCheckpoints(tabId: string): Promise<Result<readonly EditorCheckpointSummary[]>>
  restoreCheckpoint(
    input: RenderQuery & { readonly checkpointId: string; readonly notifyRenderer?: boolean }
  ): Promise<Result<JsonUiSceneView>>
  inspectSourceNode(input: {
    readonly projectId: string
    readonly filePath: string
    readonly nodePath: string
  }): Promise<Result<InspectedSourceNode>>
  saveSourceFile(input: {
    readonly projectId: string
    readonly filePath: string
  }): Promise<Result<{ readonly filePath: string; readonly dirty: boolean }>>
  undo(query: RenderQuery & { readonly notifyRenderer?: boolean }): Promise<Result<JsonUiSceneView>>
  redo(query: RenderQuery & { readonly notifyRenderer?: boolean }): Promise<Result<JsonUiSceneView>>
  saveSession(tabId: string): Promise<Result<{ readonly tabId: string; readonly dirty: boolean }>>
  reloadSession(query: RenderQuery): Promise<Result<JsonUiSceneView>>
  projectFonts(input: {
    readonly projectId: string
    readonly names?: readonly string[]
  }): Promise<Result<StudioFontBundle>>
  glyphSheets(input: {
    readonly projectId: string
    readonly pages: readonly string[]
  }): Promise<Result<readonly StudioGlyphSheetAsset[]>>
  projectTextures(input: {
    readonly projectId: string
    readonly textures: readonly string[]
  }): Promise<Result<readonly StudioTextureAsset[]>>
  revealFile(input: {
    readonly projectId: string
    readonly filePath: string
  }): Promise<Result<null>>
  openExternal(input: {
    readonly projectId: string
    readonly filePath: string
  }): Promise<Result<null>>
  confirmCloseWindow(input: {
    readonly windowId: string
    readonly action: EditorCloseDecision
  }): Promise<Result<null>>
  sendToWindow(windowId: string, channel: string, payload: unknown): boolean
  dispose(): void
}

async function runWithSession<T>(
  ctx: EditorRuntimeContext,
  tabId: string,
  fn: (session: EditorSession) => Promise<Result<T>>
): Promise<Result<T>> {
  const session = ctx.sessions.get(tabId)
  if (!session) return fail('invalid', '编辑会话不存在', { code: 'editor_tab_not_found' })
  return ctx.sessions.serial(tabId, () => fn(session))
}

async function readWithSession<T>(
  ctx: EditorRuntimeContext,
  tabId: string,
  fn: (session: EditorSession) => Promise<Result<T>> | Result<T>
): Promise<Result<T>> {
  const session = ctx.sessions.get(tabId)
  if (!session) return fail('invalid', '编辑会话不存在', { code: 'editor_tab_not_found' })
  return fn(session)
}

async function routeMutateJsonUi(
  ctx: EditorRuntimeContext,
  input: RenderQuery & {
    readonly mutation: JsonUiMutationInput
    readonly targetFile?: string
    readonly notifyRenderer?: boolean
  }
): Promise<Result<JsonUiSceneView>> {
  const host = ctx.sessions.get(input.tabId)
  if (!host) return fail('invalid', '编辑会话不存在', { code: 'editor_tab_not_found' })
  if (input.targetFile && normalizePathKey(input.targetFile) !== host.pathKey) {
    return mutateSourceFileOp(ctx, host, { ...input, targetFile: input.targetFile })
  }
  return ctx.sessions.serial(host.tabId, () => mutateSessionOp(ctx, host, input))
}

async function saveSessionAndDetached(
  ctx: EditorRuntimeContext,
  tabId: string
): Promise<Result<{ readonly tabId: string; readonly dirty: boolean }>> {
  const session = ctx.sessions.get(tabId)
  if (!session) return fail('invalid', '编辑会话不存在', { code: 'editor_tab_not_found' })
  const hostRes = await ctx.sessions.serial(tabId, () => saveHostSessionOp(ctx, session))
  if (!isOk(hostRes)) return hostRes
  const detachedRes = await saveDetachedDirtySources(ctx, session.projectId)
  if (!isOk(detachedRes)) return detachedRes
  await broadcastAllWindows(ctx)
  return hostRes
}

async function projectFontsOp(
  ctx: EditorRuntimeContext,
  input: { readonly projectId: string; readonly names?: readonly string[] }
): Promise<Result<StudioFontBundle>> {
  const projRes = await ctx.deps.projectOf(input.projectId)
  return isOk(projRes)
    ? ok(await scanProjectFonts(projRes.value, await getCachedDevPackPath(ctx), input.names))
    : projRes
}

async function glyphSheetsOp(
  ctx: EditorRuntimeContext,
  input: { readonly projectId: string; readonly pages: readonly string[] }
): Promise<Result<readonly StudioGlyphSheetAsset[]>> {
  const projRes = await ctx.deps.projectOf(input.projectId)
  return isOk(projRes)
    ? ok(await readGlyphSheets(projRes.value, await getCachedDevPackPath(ctx), input.pages))
    : projRes
}

async function projectTexturesOp(
  ctx: EditorRuntimeContext,
  input: { readonly projectId: string; readonly textures: readonly string[] }
): Promise<Result<readonly StudioTextureAsset[]>> {
  const projRes = await ctx.deps.projectOf(input.projectId)
  return isOk(projRes)
    ? ok(await readProjectTextures(projRes.value, await getCachedDevPackPath(ctx), input.textures))
    : projRes
}

function attachWindowLifecycle(ctx: EditorRuntimeContext): void {
  ctx.deps.windows.setDirtyChecker((windowId) => {
    const rec = ctx.windows.get(windowId)
    if (!rec) return 0
    return rec.tabs.filter((id) => {
      const s = ctx.sessions.get(id)
      return s ? s.currentText !== s.savedText : false
    }).length
  })
  ctx.deps.windows.onClosed((windowId) => {
    const orphanTabs = ctx.windows.removeWindow(windowId)
    cleanupOrphanSessions(ctx, orphanTabs)
    ctx.deps.onWindowClosed?.(windowId)
    void broadcastAllWindows(ctx)
  })
}

function disposeRuntime(ctx: EditorRuntimeContext): void {
  for (const stop of ctx.unwatchByProject.values()) stop()
  ctx.unwatchByProject.clear()
  ctx.assetsCache.clear()
  ctx.controlRenderCache.clear()
  ctx.deps.windows.closeAll()
  ctx.deps.watcher.dispose()
  ctx.deps.worker.dispose()
}

function createRuntimeContext(deps: StudioEditorDeps): EditorRuntimeContext {
  const ctx: EditorRuntimeContext = {
    deps,
    windows: createWindowRegistry(),
    sessions: createSessionRegistry(),
    unwatchByProject: new Map(),
    assetsCache: new Map(),
    controlRenderCache: new Map()
  }
  attachWindowLifecycle(ctx)
  return ctx
}

function createProjectAssetOps(ctx: EditorRuntimeContext) {
  return {
    projectFonts: (input: { readonly projectId: string; readonly names?: readonly string[] }) =>
      projectFontsOp(ctx, input),
    glyphSheets: (input: { readonly projectId: string; readonly pages: readonly string[] }) =>
      glyphSheetsOp(ctx, input),
    projectTextures: (input: {
      readonly projectId: string
      readonly textures: readonly string[]
    }) => projectTexturesOp(ctx, input),
    revealFile: (input: { readonly projectId: string; readonly filePath: string }) =>
      projectFileActionOp(ctx, input, 'reveal'),
    openExternal: (input: { readonly projectId: string; readonly filePath: string }) =>
      projectFileActionOp(ctx, input, 'open')
  }
}

export function createStudioEditorService(deps: StudioEditorDeps): StudioEditorService {
  const ctx = createRuntimeContext(deps)
  return {
    ...createWindowOps(ctx),
    ...createProjectAssetOps(ctx),
    renderJsonUi: (query) =>
      readWithSession(ctx, query.tabId, (s) => renderSessionView(ctx, s, query)),
    previewJsonUiNode: (query) =>
      readWithSession(ctx, query.tabId, (s) => previewNodeOp(ctx, s, query)),
    mutateJsonUi: (input) => routeMutateJsonUi(ctx, input),
    batchMutateJsonUi: (input) =>
      runWithSession(ctx, input.tabId, (s) => batchMutateSessionOp(ctx, s, input)),
    screenshotJsonUi: (query) =>
      readWithSession(ctx, query.tabId, (s) => screenshotSessionOp(ctx, s, query)),
    draftPreview: (query) =>
      readWithSession(ctx, query.tabId, (s) => draftPreviewOp(ctx, s, query)),
    draftApply: (input) => runWithSession(ctx, input.tabId, (s) => applyDraftOp(ctx, s, input)),
    draftDiscard: (input) =>
      runWithSession(ctx, input.tabId, (s) => discardDraftOp(ctx, s, input.notifyRenderer)),
    mockupUpsert: (input) => runWithSession(ctx, input.tabId, (s) => upsertMockupOp(ctx, s, input)),
    mockupList: (tabId) => readWithSession(ctx, tabId, (s) => listMockupsOp(ctx, s)),
    mockupGet: (input) =>
      readWithSession(ctx, input.tabId, (s) => getMockupOp(ctx, s, input.mockupId)),
    mockupDelete: (input) =>
      runWithSession(ctx, input.tabId, async (s) => deleteMockupOp(ctx, s, input.mockupId)),
    designAssets: (input) =>
      readWithSession(ctx, input.tabId, (s) => listDesignAssetsOp(ctx, s, input)),
    listSessions: () => listSessionsOp(ctx),
    createCheckpoint: (input) =>
      runWithSession(ctx, input.tabId, async (s) => createCheckpointOp(ctx, s, input.label)),
    listCheckpoints: (tabId) => readWithSession(ctx, tabId, (s) => listCheckpointsOp(ctx, s)),
    restoreCheckpoint: (input) =>
      runWithSession(ctx, input.tabId, (s) => restoreCheckpointOp(ctx, s, input)),
    inspectSourceNode: (input) => inspectSourceNodeOp(ctx, input),
    saveSourceFile: (input) => saveSourceFileOp(ctx, input),
    undo: (query) =>
      runWithSession(ctx, query.tabId, (s) => stepHistoryOp(ctx, s, { query, dir: 'undo' })),
    redo: (query) =>
      runWithSession(ctx, query.tabId, (s) => stepHistoryOp(ctx, s, { query, dir: 'redo' })),
    saveSession: (tabId) => saveSessionAndDetached(ctx, tabId),
    reloadSession: (query) =>
      runWithSession(ctx, query.tabId, (s) => reloadSessionOp(ctx, s, query)),
    confirmCloseWindow: (input) =>
      confirmCloseWindowOp(ctx, input, (s) => saveSessionAndDetached(ctx, s.tabId)),
    sendToWindow(windowId, channel, payload) {
      if (!ctx.windows.get(windowId)) return false
      ctx.deps.windows.send(windowId, channel, payload)
      return true
    },
    dispose: () => disposeRuntime(ctx)
  }
}
