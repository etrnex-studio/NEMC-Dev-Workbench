import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ok, type Result } from '@workbench/shared'
import type { ItemBrief } from '../../../shared/dto/listing'
import { accountsView } from './__fixtures__/accounts'
import { useItemBriefsStore } from './item-briefs.store'
import { useSessionStore } from './session.store'

const calls = vi.hoisted(
  () =>
    [] as { readonly ids: readonly string[]; readonly resolve: (result: Result<unknown>) => void }[]
)

vi.mock('../ipc/invoke', () => ({
  invoke: (_channel: string, req: { ids: readonly string[] }) =>
    new Promise((resolve) => calls.push({ ids: req.ids, resolve }))
}))
vi.mock('../ipc/client', () => ({ subscribe: () => () => undefined }))

const brief = (id: string, name = id) => ({ id, name }) as unknown as ItemBrief

describe('item-briefs.store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    calls.length = 0
  })

  it('切换账号前发出的批次晚到时丢弃，之后可以为新账号重新请求', async () => {
    const session = useSessionStore()
    session.view = accountsView('a')
    const store = useItemBriefsStore()
    const pending = store.ensure(['1'])
    session.view = accountsView('b')
    await nextTick()
    calls[0]?.resolve(ok([brief('1')]))
    await pending
    expect(store.get('1')).toBeNull()
    void store.ensure(['1'])
    expect(calls).toHaveLength(2)
  })

  it('invalidate 按 ID 精确失效并递增序号，refresh 立即回源拉取新数据', async () => {
    const session = useSessionStore()
    session.view = accountsView('a')
    const store = useItemBriefsStore()

    const first = store.ensure(['1', '2'])
    calls[0]?.resolve(ok([brief('1', '旧名称A'), brief('2', '名称B')]))
    await first
    expect(store.get('1')?.name).toBe('旧名称A')
    expect(store.get('2')?.name).toBe('名称B')

    store.invalidate(['1'])
    expect(store.get('1')).toBeNull()
    expect(store.get('2')?.name).toBe('名称B')
    expect(store.lastInvalidated).toEqual({ seq: 1, ids: ['1'] })

    const second = store.ensure(['1', '2'])
    expect(calls[1]?.ids).toEqual(['1'])
    calls[1]?.resolve(ok([brief('1', '新名称A')]))
    await second
    expect(store.get('1')?.name).toBe('新名称A')

    const refreshed = store.refresh(['2'])
    expect(calls[2]?.ids).toEqual(['2'])
    calls[2]?.resolve(ok([brief('2', '新名称B')]))
    await refreshed
    expect(store.get('2')?.name).toBe('新名称B')
    expect(store.lastInvalidated).toEqual({ seq: 2, ids: ['2'] })

    store.invalidate()
    expect(store.get('1')).toBeNull()
    expect(store.get('2')).toBeNull()
    expect(store.lastInvalidated).toEqual({ seq: 3, ids: null })
  })
})
