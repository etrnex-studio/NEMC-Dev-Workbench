import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ok, type Result } from '@workbench/shared'
import type { ItemBrief } from '../../../shared/dto/listing'
import { accountsView } from './__fixtures__/accounts'
import { useItemBriefsStore } from './item-briefs.store'
import { useSessionStore } from './session.store'

const calls = vi.hoisted(() => [] as ((result: Result<unknown>) => void)[])

vi.mock('../ipc/invoke', () => ({
  invoke: () => new Promise((resolve) => calls.push(resolve))
}))
vi.mock('../ipc/client', () => ({ subscribe: () => () => undefined }))

const brief = (id: string) => ({ id }) as unknown as ItemBrief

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
    calls[0]?.(ok([brief('1')]))
    await pending
    expect(store.get('1')).toBeNull()
    void store.ensure(['1'])
    expect(calls).toHaveLength(2)
  })
})
