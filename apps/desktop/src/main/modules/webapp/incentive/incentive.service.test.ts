import { createNemcClient } from '@workbench/nemc-api'
import { createDemoPlatform } from '@workbench/nemc-api/demo'
import { isOk, type Result } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { loadCouponActivities, loadCouponOverview, loadUseContext } from './incentive.coupons'
import { loadOverview, toActivityView, toIncentiveLink } from './incentive.service'

const client = () => createNemcClient({ fetch: createDemoPlatform({ latencyMs: 0 }).fetch })

function value<T>(result: Result<T>): T {
  if (!isOk(result)) throw new Error(`${result.kind}: ${result.message}`)
  return result.value
}

describe('激励专区的跳转地址', () => {
  it('https 外链原样打开，站内路径换成开发者平台网页，其余不跳转', () => {
    expect(toIncentiveLink('https://mc.163.com/dev/')).toBe('https://mc.163.com/dev/')
    expect(toIncentiveLink('#/incomes')).toBe('https://mcdev.webapp.163.com/#/incomes')
    expect(toIncentiveLink('incentiveHistory')).toBe(
      'https://mcdev.webapp.163.com/#/incentiveHistory'
    )
    expect(toIncentiveLink('http://example.invalid')).toBeNull()
    expect(toIncentiveLink('  ')).toBeNull()
  })
})

describe('激励专区主进程视图', () => {
  it('概况：本月激励金、协议标记、只保留平台图片的横幅', async () => {
    const overview = value(await loadOverview(client(), true))
    expect(overview).toMatchObject({ demo: true, monthFund: 128, agreementRequired: true })
    expect(overview.banners.every((b) => b.image.startsWith('data:image/'))).toBe(true)
    expect(overview.notices[1]?.url).toBeNull()
  })

  it('活动详情的 HTML 转成纯文本', async () => {
    const detail = value(await client().incentive.activity('IA8'))
    const view = toActivityView(detail)
    expect(view.notice).toContain('获奖名单')
    expect(view.notice).not.toContain('<p>')
    expect(view).not.toHaveProperty('noticeHtml')
  })
})

describe('推广券与折扣券活动主进程视图', () => {
  it('推广券页头部计数与使用弹窗的全部券', async () => {
    const c = client()
    expect(value(await loadCouponOverview(c))).toMatchObject({
      couponCount: 15,
      recordCount: 5,
      usingCount: 1
    })
    const context = value(await loadUseContext(c))
    expect(context.coupons).toHaveLength(15)
  })

  it('参与模组的类型名称取自 mc_consts', async () => {
    const list = value(await loadCouponActivities(client()))
    expect(list[1]?.items[0]).toEqual({
      itemId: 'demo-item-201',
      itemName: '方块工坊',
      typeName: 'AddOn',
      subTypeName: '综合'
    })
  })
})
