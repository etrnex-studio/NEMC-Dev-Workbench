import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import type { SectionId } from '../../../../../../shared/editor'

/** 分区导航：记录各分区元素，滚动时高亮视口上部的分区，点击时平滑滚动到分区。 */
export function useSectionNav(order: Ref<readonly SectionId[]>) {
  const active = ref<SectionId | null>(null)
  const elements = new Map<SectionId, Element>()
  const inView = new Set<SectionId>()
  let observer: IntersectionObserver | null = null
  // 点击导航后的平滑滚动期间不随滚动改变高亮
  let lockedUntil = 0

  function refresh(): void {
    if (Date.now() < lockedUntil) return
    active.value = order.value.find((id) => inView.has(id)) ?? active.value
  }

  function register(id: SectionId, el: unknown): void {
    const previous = elements.get(id)
    if (previous === el) return
    if (previous) observer?.unobserve(previous)
    if (el instanceof Element) {
      elements.set(id, el)
      observer?.observe(el)
    } else {
      elements.delete(id)
      inView.delete(id)
    }
  }

  function scrollTo(id: SectionId): void {
    active.value = id
    lockedUntil = Date.now() + 600
    elements.get(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  onMounted(() => {
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = [...elements].find(([, el]) => el === entry.target)?.[0]
          if (!id) continue
          if (entry.isIntersecting) inView.add(id)
          else inView.delete(id)
        }
        refresh()
      },
      // 只把视口上部 40% 视为“当前”，长分区滚过一半时就切换
      { rootMargin: '-80px 0px -60% 0px' }
    )
    for (const el of elements.values()) observer.observe(el)
    active.value = order.value[0] ?? null
  })

  onBeforeUnmount(() => observer?.disconnect())

  return { active, register, scrollTo }
}
