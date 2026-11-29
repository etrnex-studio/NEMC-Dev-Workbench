import { onBeforeUnmount, onMounted, ref } from 'vue'

const STORAGE_KEY = 'nw.sider.collapsed'

export function readSiderCollapsed(storage?: Storage): boolean {
  try {
    const target = storage ?? (typeof localStorage === 'undefined' ? null : localStorage)
    return target?.getItem(STORAGE_KEY) === '1'
  } catch {
    // 禁用存储时退回默认展开
    return false
  }
}

export function writeSiderCollapsed(value: boolean, storage?: Storage): void {
  try {
    const target = storage ?? (typeof localStorage === 'undefined' ? null : localStorage)
    target?.setItem(STORAGE_KEY, value ? '1' : '0')
  } catch {
    // 存储不可用时仅在本次运行保持状态
  }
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

export function isSiderToggleShortcut(
  event: Pick<KeyboardEvent, 'altKey' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'key' | 'target'>
): boolean {
  if (event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey)) return false
  if (event.key.toLowerCase() !== 'b') return false
  return !isEditableTarget(event.target)
}

/** 侧栏收起状态：持久化到 localStorage，并支持 Ctrl+B（macOS 为 Cmd+B）快速切换。 */
export function useSiderCollapse() {
  const collapsed = ref(readSiderCollapsed())

  function set(next: boolean): void {
    collapsed.value = next
    writeSiderCollapsed(next)
  }

  const toggle = (): void => set(!collapsed.value)

  function onKeydown(event: KeyboardEvent): void {
    if (!isSiderToggleShortcut(event)) return
    event.preventDefault()
    toggle()
  }

  onMounted(() => window.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))

  return { collapsed, set, toggle }
}
