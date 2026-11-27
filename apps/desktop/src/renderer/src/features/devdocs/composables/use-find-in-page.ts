import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { findRanges } from '../markdown/find-text'

/** CSS 自定义高亮的名称，样式在 theme/global.css。 */
const ALL = 'nw-find'
const CURRENT = 'nw-find-current'

function clearHighlights(): void {
  CSS.highlights.delete(ALL)
  CSS.highlights.delete(CURRENT)
}

/** 当前匹配不在可见区域时滚到容器上部三分之一处。 */
function reveal(range: Range, scroller: HTMLElement): void {
  const rect = range.getBoundingClientRect()
  const box = scroller.getBoundingClientRect()
  if (rect.top >= box.top && rect.bottom <= box.bottom) return
  scroller.scrollBy({ top: rect.top - box.top - box.height / 3, behavior: 'smooth' })
}

interface FindControls {
  readonly open: Ref<boolean>
  show(): void
  close(): void
  step(delta: 1 | -1): void
}

/** Ctrl+F（macOS 为 ⌘F）打开或聚焦查找栏；F3 / Shift+F3 下一个、上一个；Esc 关闭。 */
function useFindShortcuts(find: FindControls, focusBar: () => void): void {
  function onKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
      event.preventDefault()
      if (find.open.value) focusBar()
      else find.show()
    } else if (event.key === 'F3' && find.open.value) {
      event.preventDefault()
      find.step(event.shiftKey ? -1 : 1)
    } else if (event.key === 'Escape' && find.open.value) find.close()
  }
  onMounted(() => window.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
}

/**
 * 页内查找（类似浏览器的 Ctrl+F）：高亮容器内全部匹配，当前匹配另用一种颜色并滚动到可见；
 * 内容变化（换页）时调用 refresh 重新查找；focusBar 聚焦查找栏的输入框。
 */
export function useFindInPage(scroller: Ref<HTMLElement | null>, focusBar: () => void) {
  const open = ref(false)
  const query = ref('')
  const count = ref(0)
  const index = ref(0)
  let ranges: Range[] = []
  /** 下一次查找后定位到第几处（从 0 开始），由 search 指定。 */
  let target = 0

  function paint(): void {
    const current = ranges[index.value]
    CSS.highlights.set(ALL, new Highlight(...ranges))
    if (current) {
      CSS.highlights.set(CURRENT, new Highlight(current))
      if (scroller.value) reveal(current, scroller.value)
    } else CSS.highlights.delete(CURRENT)
  }

  function refresh(): void {
    ranges = open.value && scroller.value ? findRanges(scroller.value, query.value) : []
    count.value = ranges.length
    index.value = Math.min(target, Math.max(ranges.length - 1, 0))
    target = 0
    if (ranges.length) paint()
    else clearHighlights()
  }

  function step(delta: 1 | -1): void {
    if (!ranges.length) return
    index.value = (index.value + delta + ranges.length) % ranges.length
    paint()
  }

  function close(): void {
    open.value = false
    ranges = []
    count.value = 0
    clearHighlights()
  }

  function show(): void {
    open.value = true
    refresh()
  }

  /** 打开查找栏查找 text，并定位到第 at 处（超出时为最后一处）。 */
  function search(text: string, at: number): void {
    target = at
    open.value = true
    if (query.value === text) refresh()
    else query.value = text
  }

  watch(query, refresh)
  useFindShortcuts({ open, show, close, step }, focusBar)
  onBeforeUnmount(clearHighlights)

  return {
    open,
    query,
    count,
    index,
    refresh,
    next: () => step(1),
    previous: () => step(-1),
    show,
    search,
    close
  }
}
