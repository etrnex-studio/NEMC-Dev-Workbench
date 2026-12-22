import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fail, ok, type Result } from '@workbench/shared'
import type { CommunityBadges } from '../../../shared/dto/community'
import { accountsView } from './__fixtures__/accounts'
import { useBadgesStore } from './badges.store'
import { useSessionStore } from './session.store'

const calls = vi.hoisted(() => [] as ((result: Result<unknown>) => void)[])

vi.mock('../ipc/invoke', () => ({
  invoke: () => new Promise((resolve) => calls.push(resolve))
}))
vi.mock('../ipc/client', () => ({ subscribe: () => () => undefined }))

const badges = (unreadMail: number): CommunityBadges => ({
  unreadMail,
  creditPoint: false,
  reviewActivity: false,
  wishlistAnalysis: false
})

/** 当前账号为 a，提醒已开始刷新。 */
async function setup() {
  const session = useSessionStore()
  session.view = accountsView('a')
  const store = useBadgesStore()
  store.start()
  await nextTick()
  return { session, store }
}

describe('badges.store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    calls.length = 0
  })

  it('切换账号前发出的请求晚到时丢弃，不覆盖新账号的计数', async () => {
    const { session, store } = await setup()
    session.view = accountsView('b')
    await nextTick()
    calls[1]?.(ok(badges(2)))
    calls[0]?.(ok(badges(9)))
    await vi.waitFor(() => expect(store.badges.unreadMail).toBe(2))
    await Promise.resolve()
    expect(store.badges.unreadMail).toBe(2)
  })

  it('切换账号后请求失败时清空，不留上一个账号的计数', async () => {
    const { session, store } = await setup()
    calls[0]?.(ok(badges(5)))
    await vi.waitFor(() => expect(store.badges.unreadMail).toBe(5))
    session.view = accountsView('b')
    await nextTick()
    expect(store.badges.unreadMail).toBe(0)
    calls[1]?.(fail('unknown', '超时'))
    await Promise.resolve()
    expect(store.badges.unreadMail).toBe(0)
  })

  it('作品活动标记已看后本会话内抑制红点，服务端归零后再次出现或切换账号会恢复', async () => {
    const { session, store } = await setup()
    calls[0]?.(ok({ ...badges(0), reviewActivity: true }))
    await vi.waitFor(() => expect(store.badges.reviewActivity).toBe(true))

    store.markReviewActivitySeen()
    expect(store.badges.reviewActivity).toBe(false)

    // 服务端若仍返回 reviewActivity=true，同账号会话内不复读
    const refresh1 = store.refresh()
    calls[1]?.(ok({ ...badges(0), reviewActivity: true }))
    await refresh1
    expect(store.badges.reviewActivity).toBe(false)

    // 服务端先归零后再有新活动时，重新亮起
    const refresh2 = store.refresh()
    calls[2]?.(ok({ ...badges(0), reviewActivity: false }))
    await refresh2
    const refresh3 = store.refresh()
    calls[3]?.(ok({ ...badges(0), reviewActivity: true }))
    await refresh3
    expect(store.badges.reviewActivity).toBe(true)

    // 再次抑制后切换账号，新账号红点不受影响
    store.markReviewActivitySeen()
    expect(store.badges.reviewActivity).toBe(false)
    session.view = accountsView('b')
    await nextTick()
    calls[4]?.(ok({ ...badges(0), reviewActivity: true }))
    await vi.waitFor(() => expect(store.badges.reviewActivity).toBe(true))
  })
})
