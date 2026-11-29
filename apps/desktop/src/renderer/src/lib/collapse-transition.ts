/**
 * 高度折叠过渡钩子：配合 Vue 原生 <Transition name="nw-collapse"> 与 v-if 使用，
 * 避免 Naive UI NCollapseTransition 的静态槽标记阻塞展开期间的内容响应更新。
 */
const reset = (el: Element): void => {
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
