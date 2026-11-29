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

  async function refresh(): Promise<void> {
    const current = ++generation
    if (session.active?.session.state !== 'active') return void (badges.value = EMPTY)
    const result = await invoke('community:badges', null)
    if (isOk(result) && current === generation) badges.value = result.value
  }

  function start(): void {
    if (timer) return
    timer = setInterval(() => void refresh(), INTERVAL)
    watch(
      () => [session.active?.id, session.active?.session.state] as const,
      ([id], before) => {
        // 换了账号先清空：请求失败时不会留着上一个账号的计数
        if (id !== before?.[0]) badges.value = EMPTY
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

  return { badges, refresh, start }
})
