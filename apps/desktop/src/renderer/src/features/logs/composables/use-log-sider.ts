import { isOk } from '@workbench/shared'
import { getCurrentInstance, onMounted, onScopeDispose, ref } from 'vue'
import { readStorageText, writeStorageText } from '../../../lib/web-storage'
import { logsApi } from '../logs-api'
import { nextResize } from './window-resize'

const STORAGE_KEY = 'nw.logs.siderCollapsed'

export function readLogSiderCollapsed(storage?: Storage): boolean {
  return readStorageText(STORAGE_KEY, { storage }) === '1'
}

export function writeLogSiderCollapsed(collapsed: boolean, storage?: Storage): void {
  writeStorageText(STORAGE_KEY, collapsed ? '1' : '0', { storage })
}

interface EditableLike {
  readonly isContentEditable?: boolean
  readonly tagName?: string
}

function isEditableTarget(target: unknown): boolean {
  if (!target || typeof target !== 'object') return false
  const el = target as EditableLike
  if (el.isContentEditable) return true
  const tag = (el.tagName ?? '').toUpperCase()
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

export function isLogSiderShortcut(
  event: Pick<KeyboardEvent, 'altKey' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'key' | 'target'>
): boolean {
  if (event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey)) return false
  if (event.key.toLowerCase() !== 'b') return false
  return !isEditableTarget(event.target)
}

/** 请求主进程调整最小宽与窗口宽度；改了窗口大小时等到新尺寸生效的那一帧再返回。 */
async function syncWindowSider(collapsed: boolean, resize = true): Promise<void> {
  const resized = resize ? nextResize() : null
  const done = await logsApi.sider(collapsed, resize)
  if (resized && isOk(done) && done.value.resized) await resized
}

/**
 * 日志窗口左侧来源栏展收：与动态调试面板采用同一套零挤压节奏。
 * 展开：先加宽窗口并恢复最小宽，新尺寸生效的那一帧再展开侧栏并滑入列表；
 * 收起：完整列表滑出期间保留列宽，滑出结束后降低最小宽并收回窗口，新尺寸生效后再切换为图标轨。
 */
export function useLogSider() {
  const initialCollapsed = readLogSiderCollapsed()
  const expanded = ref(!initialCollapsed)
  /** 完整列表离场到窗口收回之间保留原列宽，避免日志内容来回跳动。 */
  const reserved = ref(false)
  let busy = false

  async function setExpanded(next: boolean): Promise<void> {
    if (next === expanded.value || reserved.value || busy) return
    busy = true
    try {
      if (next) {
        await syncWindowSider(false, true)
        expanded.value = true
        writeLogSiderCollapsed(false)
        return
      }
      reserved.value = true
      expanded.value = false
      writeLogSiderCollapsed(true)
    } finally {
      if (next) busy = false
    }
  }

  /** 完整列表滑出结束（Transition 的 after-leave）：此时缩小窗口再释放列宽。 */
  async function afterLeave(): Promise<void> {
    try {
      await syncWindowSider(true, true)
    } finally {
      reserved.value = false
      busy = false
    }
  }

  const toggle = (): Promise<void> => setExpanded(!expanded.value)

  function onKeydown(event: KeyboardEvent): void {
    if (!isLogSiderShortcut(event)) return
    event.preventDefault()
    void toggle()
  }

  if (getCurrentInstance()) {
    onMounted(() => {
      window.addEventListener('keydown', onKeydown)
      // 窗口初次按记住的收起态打开时，仅同步主进程的最小宽度，不做跳变缩放
      if (initialCollapsed) void syncWindowSider(true, false)
    })
  }
  onScopeDispose(() => {
    if (typeof window !== 'undefined') window.removeEventListener('keydown', onKeydown)
  })

  return { expanded, reserved, setExpanded, afterLeave, toggle }
}
