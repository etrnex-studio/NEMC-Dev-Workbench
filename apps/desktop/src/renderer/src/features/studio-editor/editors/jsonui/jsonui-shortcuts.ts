/** JSON UI 编辑器键盘快捷键、相对窗口自适应的独立缩放倍率与控件剪贴板序列化。 */
import { computed, ref, type Ref } from 'vue'
import type {
  JsonUiEditableNode,
  JsonUiMutationInput
} from '../../../../../../shared/dto/studio-editor'

const INPUT_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

export const CONTROL_DRAG_MIME = 'application/x-nw-jsonui-control'

interface CopiedControlPayload {
  readonly key: string
  readonly control: Record<string, unknown>
}

/** 窗口内共享的控件剪贴板，支持跨节点与跨标签页复制粘贴。 */
const editorControlClipboard = ref<CopiedControlPayload | null>(null)

function serializeEditableNode(node: JsonUiEditableNode): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(node.props)) {
    if (k !== 'controls') out[k] = structuredClone(v)
  }
  if (node.children.length > 0) {
    out['controls'] = node.children.map((child) => ({
      [child.key]: serializeEditableNode(child)
    }))
  }
  return out
}

export interface ShortcutHandlers {
  readonly selectedEditablePath: () => string | null
  readonly save: () => Promise<void>
  readonly undo: () => Promise<void>
  readonly redo: () => Promise<void>
  readonly copy: () => void
  readonly cut: () => Promise<void>
  readonly paste: () => Promise<void>
  readonly stepZoom: (delta: number) => void
  readonly resetZoom: () => void
  readonly mutate: (mutation: JsonUiMutationInput) => Promise<void>
}

function dispatchZoomShortcut(e: KeyboardEvent, key: string, h: ShortcutHandlers): boolean {
  if (key === '=' || key === '+') {
    e.preventDefault()
    h.stepZoom(0.25)
    return true
  }
  if (key === '-') {
    e.preventDefault()
    h.stepZoom(-0.25)
    return true
  }
  if (key === '0') {
    e.preventDefault()
    h.resetZoom()
    return true
  }
  return false
}

function dispatchClipboardShortcut(e: KeyboardEvent, key: string, h: ShortcutHandlers): boolean {
  if (key === 'c') return (e.preventDefault(), h.copy(), true)
  if (key === 'x') return (e.preventDefault(), void h.cut(), true)
  if (key === 'v') return (e.preventDefault(), void h.paste(), true)
  const target = h.selectedEditablePath()
  if (key === 'd' && target) {
    e.preventDefault()
    void h.mutate({ kind: 'duplicate', targetPath: target })
    return true
  }
  return false
}

function dispatchModShortcut(e: KeyboardEvent, key: string, h: ShortcutHandlers): boolean {
  if (dispatchZoomShortcut(e, key, h)) return true
  if (key === 'z') return (e.preventDefault(), void h.undo(), true)
  if (key === 'y') return (e.preventDefault(), void h.redo(), true)
  return dispatchClipboardShortcut(e, key, h)
}

const ISOLATED_SHORTCUT_SELECTOR = '.agent-panel, .n-modal, .n-popover, .n-dropdown'

function isInsideIsolatedSurface(e: KeyboardEvent): boolean {
  const target = e.target instanceof Element ? e.target : null
  const active = document.activeElement instanceof Element ? document.activeElement : null
  return Boolean(
    target?.closest(ISOLATED_SHORTCUT_SELECTOR) || active?.closest(ISOLATED_SHORTCUT_SELECTOR)
  )
}

function hasTextSelection(): boolean {
  return Boolean(window.getSelection()?.toString().trim())
}

function isInputFocused(): boolean {
  const el = document.activeElement as HTMLElement | null
  if (!el) return false
  return INPUT_TAGS.has(el.tagName) || el.isContentEditable
}

/** 窗口自适应倍率（fitScale）与用户手动缩放（userZoom，默认 1.0 = 100%）解耦。 */
export function createZoomApi(zoomState: {
  readonly fitScale: Ref<number>
  readonly userZoom: Ref<number>
}) {
  const effectiveZoom = computed(() =>
    Number((zoomState.fitScale.value * zoomState.userZoom.value).toFixed(4))
  )
  return {
    effectiveZoom,
    stepZoom: (delta: number): void => {
      zoomState.userZoom.value = Math.max(
        0.25,
        Math.min(4, Number((zoomState.userZoom.value + delta).toFixed(2)))
      )
    },
    resetZoom: (): void => {
      zoomState.userZoom.value = 1
    },
    applyAutoFit: (fit: number): void => {
      zoomState.fitScale.value = fit
    }
  }
}

export interface QueuedMutation {
  readonly tabId: string
  readonly mutation: JsonUiMutationInput
  readonly targetFile?: string
}

function mergeQueuedMutation(
  queued: QueuedMutation | undefined,
  next: QueuedMutation
): QueuedMutation | null {
  if (
    queued &&
    queued.tabId === next.tabId &&
    queued.targetFile === next.targetFile &&
    queued.mutation.kind === 'setProps' &&
    next.mutation.kind === 'setProps' &&
    queued.mutation.targetPath === next.mutation.targetPath
  ) {
    return {
      tabId: next.tabId,
      targetFile: next.targetFile,
      mutation: {
        kind: 'setProps',
        targetPath: next.mutation.targetPath,
        patch: { ...queued.mutation.patch, ...next.mutation.patch }
      }
    }
  }
  return null
}

export function createMutationRunner(
  runOne: (item: QueuedMutation) => Promise<void>,
  getTabId: () => string
) {
  let active = false
  const queue: QueuedMutation[] = []
  const flush = async (): Promise<void> => {
    if (active) return
    active = true
    try {
      while (queue.length > 0) {
        const next = queue.shift()
        if (!next || next.tabId !== getTabId()) continue
        try {
          await runOne(next)
        } catch {
          // 单次变更失败不阻塞后续队列刷新
        }
      }
    } finally {
      active = false
    }
  }
  const enqueue = (mutation: JsonUiMutationInput, targetFile?: string): Promise<void> => {
    const tabId = getTabId()
    const item: QueuedMutation = targetFile ? { tabId, mutation, targetFile } : { tabId, mutation }
    const last = queue[queue.length - 1]
    const merged = mergeQueuedMutation(last, item)
    if (merged) queue[queue.length - 1] = merged
    else queue.push(item)
    return flush()
  }
  const clear = (): void => {
    queue.length = 0
  }
  return { enqueue, clear }
}

function shouldYieldToNativeText(e: KeyboardEvent, mod: boolean, key: string): boolean {
  if (isInputFocused() || isInsideIsolatedSurface(e)) return true
  return mod && (key === 'c' || key === 'x') && hasTextSelection()
}

export function createClipboardApi(
  sel: {
    readonly editableByPath: Ref<Map<string, JsonUiEditableNode>>
    readonly selectedEditable: Ref<JsonUiEditableNode | null>
    readonly addTargetPath: Ref<string>
    readonly resolveTargetPath: (scenePath: string) => string
  },
  mutate: (mutation: JsonUiMutationInput) => Promise<void>
) {
  const hasClipboard = computed(() => editorControlClipboard.value !== null)
  const copyNode = (path?: string): void => {
    const astPath = path ? sel.resolveTargetPath(path) : (sel.selectedEditable.value?.path ?? null)
    const node = astPath ? sel.editableByPath.value.get(astPath) : null
    if (!node) return
    editorControlClipboard.value = { key: node.key, control: serializeEditableNode(node) }
  }
  const cutNode = async (path?: string): Promise<void> => {
    const astPath = path ? sel.resolveTargetPath(path) : (sel.selectedEditable.value?.path ?? null)
    if (!astPath || !sel.editableByPath.value.has(astPath)) return
    copyNode(astPath)
    await mutate({ kind: 'delete', targetPath: astPath })
  }
  const pasteNode = async (parentPath?: string): Promise<void> => {
    const clip = editorControlClipboard.value
    if (!clip) return
    const target = parentPath ? sel.resolveTargetPath(parentPath) : sel.addTargetPath.value
    await mutate({
      kind: 'paste',
      parentPath: target || '/',
      key: clip.key,
      control: structuredClone(clip.control)
    })
  }
  return { hasClipboard, copyNode, cutNode, pasteNode }
}

export function dispatchEditorShortcut(e: KeyboardEvent, h: ShortcutHandlers): void {
  const mod = e.ctrlKey || e.metaKey
  const key = e.key.toLowerCase()
  if (mod && key === 's') {
    e.preventDefault()
    void h.save()
    return
  }
  if (shouldYieldToNativeText(e, mod, key)) return
  if (mod && dispatchModShortcut(e, key, h)) return
  const target = h.selectedEditablePath()
  if (target && (e.key === 'Delete' || e.key === 'Backspace')) {
    e.preventDefault()
    void h.mutate({ kind: 'delete', targetPath: target })
  }
}
