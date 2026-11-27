import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fail, ok, type Result } from '@workbench/shared'
import type { ListingTabsView } from '../../../../../shared/dto/listing'
import { accountsView } from '../../../stores/__fixtures__/accounts'
import { useSessionStore } from '../../../stores/session.store'
import { useListingTabsStore } from './listing-tabs.store'

const calls = vi.hoisted(() => [] as ((result: Result<ListingTabsView>) => void)[])

vi.mock('../../../domains/listing/listing-api', () => ({
  listingApi: { tabs: () => new Promise((resolve) => calls.push(resolve)) }
}))
vi.mock('../../../ipc/client', () => ({ subscribe: () => () => undefined }))
vi.mock('../../../ipc/invoke', () => ({ invoke: vi.fn() }))

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('listing-tabs.store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    calls.length = 0
  })

  it('同一账号只查询一次；切换账号时清空并重新查询，旧账号的结果丢弃', async () => {
    const session = useSessionStore()
    session.view = accountsView('a')
    const store = useListingTabsStore()
    void store.ensure()
    void store.ensure()
    expect(calls).toHaveLength(1)
    session.view = accountsView('b')
    await nextTick()
    expect(calls).toHaveLength(2)
    calls[1]?.(ok({ combos: false, persona: true }))
    calls[0]?.(ok({ combos: true, persona: false }))
    await flush()
    expect(store.visible).toEqual({ combos: false, persona: true })
  })

  it('查询失败时下次再试', async () => {
    const session = useSessionStore()
    session.view = accountsView('a')
    const store = useListingTabsStore()
    const first = store.ensure()
    calls[0]?.(fail('unknown', '超时'))
    await first
    void store.ensure()
    expect(calls).toHaveLength(2)
  })
})
