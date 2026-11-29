import { describe, expect, it, vi } from 'vitest'
import { ok } from '@workbench/shared'
import type { McdkOptions } from '../../../shared/dto/mcdk'
import { createMemoryStore } from '../../infra/json-store'
import { defaultMcdkOptions } from './mcdk.options.schema'
import { createMcdkOptions } from './mcdk.options.service'

describe('MCDK 设置变更事件推送', () => {
  it('update、choose 与 reset 保存后均触发 changed 回调，供界面实时刷新', async () => {
    const store = createMemoryStore<McdkOptions>(defaultMcdkOptions())
    const changed = vi.fn<(o: McdkOptions) => void>()
    const service = createMcdkOptions({
      store,
      choose: async () => ok('C:\\skins\\alex.png'),
      changed
    })

    const initial = await service.get()
    const updated = await service.update({ ...initial, autoJoin: !initial.autoJoin })
    expect(changed).toHaveBeenCalledTimes(1)
    expect(changed).toHaveBeenLastCalledWith(updated)

    const chosen = await service.choose('skin')
    expect(chosen.kind).toBe('ok')
    expect(changed).toHaveBeenCalledTimes(2)
    if (chosen.kind === 'ok') expect(changed).toHaveBeenLastCalledWith(chosen.value)

    const reset = await service.reset()
    expect(changed).toHaveBeenCalledTimes(3)
    expect(changed).toHaveBeenLastCalledWith(reset)
  })
})
