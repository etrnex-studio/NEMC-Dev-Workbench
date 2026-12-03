/**
 * 高度折叠过渡钩子：仅限高度固定、无内部滚动条（overflow-y: auto）且不递归嵌套的纯展示折叠块。
 * 严禁用于停靠面板、可滚动检查器/编辑器面板或递归树节点（会测量到被压缩后的 scrollHeight 造成内容截断）。
 */
const pendingTimers = new WeakMap<Element, ReturnType<typeof setTimeout>>()

const reset = (el: Element): void => {
  const timer = pendingTimers.get(el)
  if (timer) {
    clearTimeout(timer)
    pendingTimers.delete(el)
  }
  const box = el as HTMLElement
  box.style.maxHeight = ''
  box.style.overflow = ''
}

export const collapseTransition = {
  onBeforeEnter(el: Element): void {
    const box = el as HTMLElement
    box.style.overflow = 'hidden'
    box.style.maxHeight = '0'
  },
  onEnter(el: Element): void {
    const box = el as HTMLElement
    void box.offsetHeight
    box.style.maxHeight = `${box.scrollHeight}px`
    pendingTimers.set(
      el,
      setTimeout(() => reset(el), 360)
    )
  },
  onAfterEnter: reset,
  onEnterCancelled: reset,
  onBeforeLeave(el: Element): void {
    const box = el as HTMLElement
    box.style.overflow = 'hidden'
    box.style.maxHeight = `${box.scrollHeight}px`
  },
  onLeave(el: Element): void {
    const box = el as HTMLElement
    void box.offsetHeight
    box.style.maxHeight = '0'
  },
  onAfterLeave: reset,
  onLeaveCancelled: reset
}
