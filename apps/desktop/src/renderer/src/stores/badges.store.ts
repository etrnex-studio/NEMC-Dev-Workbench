import { defineStore } from 'pinia'
import { onScopeDispose, ref, watch } from 'vue'
import { isOk } from '@workbench/shared'
import type { CommunityBadges } from '../../../shared/dto/community'
import { invoke } from '../ipc/invoke'
import { useSessionStore } from './session.store'

// 与网页端一致：每 5 分钟刷新一次未读数
const INTERVAL = 5 * 60 * 1000
const EMPTY: CommunityBadges = {
  unreadMail: 0,
  creditPoint: false,
  reviewActivity: false,
  wishlistAnalysis: false
}

/** 侧栏提醒：未读系统消息数与各入口的红点；没有有效会话时清空。 */
export const useBadgesStore = defineStore('badges', () => {
  const badges = ref<CommunityBadges>(EMPTY)
  const session = useSessionStore()
  let timer: ReturnType<typeof setInterval> | undefined
  // 只采用最后一次刷新的结果，切换账号前发出的请求回来时直接丢弃
  let generation = 0
  // 作品活动无独立清除接口，进入列表页后按网页端策略在本会话内本地置零；若后续服务端归零后再产生新活动会重新亮起
  let seenReviewActivityAccount: string | null = null

  function markReviewActivitySeen(): void {
    const id = session.active?.id ?? null
    if (!id) return
    seenReviewActivityAccount = id
    if (badges.value.reviewActivity) {
      badges.value = { ...badges.value, reviewActivity: false }
    }
  }

  async function refresh(): Promise<void> {
    const current = ++generation
    const activeId = session.active?.id ?? null
    if (!activeId || session.active?.session.state !== 'active') return void (badges.value = EMPTY)
    const result = await invoke('community:badges', null)
    if (!isOk(result) || current !== generation) return
    const next = result.value
    if (!next.reviewActivity && seenReviewActivityAccount === activeId) {
      seenReviewActivityAccount = null
    }
    badges.value =
      next.reviewActivity && seenReviewActivityAccount === activeId
        ? { ...next, reviewActivity: false }
        : next
  }

  function start(): void {
    if (timer) return
    timer = setInterval(() => void refresh(), INTERVAL)
    watch(
      () => [session.active?.id, session.active?.session.state] as const,
      ([id], before) => {
        // 换了账号先清空：请求失败时不会留着上一个账号的计数
        if (id !== before?.[0]) {
          seenReviewActivityAccount = null
          badges.value = EMPTY
        }
        void refresh()
      },
      { immediate: true }
    )
  }

  function stop(): void {
    if (!timer) return
    clearInterval(timer)
    timer = undefined
  }

  onScopeDispose(stop)

  return { badges, markReviewActivitySeen, refresh, start }
})
