import { isOk } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { createNemcClient } from '../../client'
import { createDemoPlatform } from '../../demo'

describe('演示平台：协议', () => {
  it('同意激励协议后 users/me 不再要求同意，不同意则保持', async () => {
    const c = createNemcClient({ fetch: createDemoPlatform({ latencyMs: 0 }).fetch })
    const required = async () => {
      const result = await c.incentive.account()
      return isOk(result) && result.value.agreementRequired
    }
    expect(await required()).toBe(true)
    await c.agreements.answer('bonus_agreement', false)
    expect(await required()).toBe(true)
    await c.agreements.answer('bonus_agreement', true)
    expect(await required()).toBe(false)
  })
})
