import { createNemcClient } from '@workbench/nemc-api'
import { createDemoPlatform } from '@workbench/nemc-api/demo'
import { fail, isOk, ok } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { fakeGate } from './__fixtures__/gate'
import { detailCsv } from './batch-gift.service'
import { createMarketingService } from './marketing.service'

const client = createNemcClient({ fetch: createDemoPlatform({ latencyMs: 0 }).fetch })

describe('marketing.service', () => {
  it('演示账号：页面上下文为已登录的演示账号；读写经门槛发出', async () => {
    const service = createMarketingService(fakeGate(ok({ client, demo: true })))
    expect(await service.context()).toEqual({ signedIn: true, demo: true })
    expect(await service.read((c) => c.flashSale.history())).toMatchObject({ kind: 'ok' })
    expect((await service.write('confirmBatchGiftPay', async () => ok(1))).kind).toBe('ok')
  })

  it('协议正文转成纯文本', async () => {
    const service = createMarketingService(fakeGate(ok({ client, demo: true })))
    const agreement = await service.agreement('subscription_dev_agreement_1')
    expect(agreement).toMatchObject({ kind: 'ok', value: { type: 'subscription_dev_agreement_1' } })
    if (isOk(agreement)) expect(agreement.value.text).not.toMatch(/<[a-z]/i)
  })

  it('没有登录的账号时返回未登录', async () => {
    const service = createMarketingService(fakeGate(fail('unauthenticated', 'x')))
    expect((await service.read(async () => ok(1))).kind).toBe('unauthenticated')
    expect(await service.context()).toEqual({ signedIn: false, demo: false })
  })
})

describe('detailCsv', () => {
  it('带 BOM 与中文表头，含逗号或引号的单元格加引号', () => {
    const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(
      detailCsv([
        {
          playerUid: '1',
          itemId: '2',
          itemName: 'a,"b"',
          price: 300,
          discount: 80,
          finalPrice: 240,
          status: 'success',
          failReason: ''
        }
      ])
    )
    expect(text.charCodeAt(0)).toBe(0xfeff)
    expect(text).toContain('玩家uid,模组id,模组名称')
    expect(text).toContain('1,2,"a,""b""",300,80,240,成功,')
  })
})
