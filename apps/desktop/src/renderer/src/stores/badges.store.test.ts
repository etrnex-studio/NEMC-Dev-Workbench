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
})
