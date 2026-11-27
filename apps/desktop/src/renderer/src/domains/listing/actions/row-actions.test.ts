import { describe, expect, it } from 'vitest'
import type { ListingAccount, ListingRowView } from '../../../../../shared/dto/listing'
import { rowActions, saleKey, salePlatform } from './row-actions'
import { rankOptions, validateRankForm } from '../price-rules'

const account = {
  official: false,
  canSyncPc: true,
  weakOfflineRemain: 1,
  perfExemptMonthly: 1,
  canViewData: true
} as ListingAccount

const row = (patch: Partial<ListingRowView>): ListingRowView =>
  ({
    status: 'draft',
    type: 2,
    priceType: 'diamond',
    perfExemptState: 'none',
    perfExemptUsed: 0,
    ...patch
  }) as ListingRowView

const keys = (r: ListingRowView, a = account) => rowActions(r, a).map((x) => x.key)

describe('行操作条件', () => {
  it('待提交：行内编辑与提交审核，更多中机审自测、免机审自测、删除', () => {
    const actions = rowActions(row({}), account)
    expect(actions.filter((a) => a.inline).map((a) => a.key)).toEqual([
      'view',
      'edit',
      'applyReview'
    ])
    expect(keys(row({}))).toEqual(
      expect.arrayContaining(['selfTest', 'selfTestNoCheck', 'delete', 'perfExempt'])
    )
  })

  it('加急在系统处理中或已加急时禁用；性能免审额度用完时禁用', () => {
    const urgent = (r: ListingRowView) => rowActions(r, account).find((a) => a.key === 'urgent')
    expect(urgent(row({ status: 'preparing' }))?.disabled).toBe(true)
    expect(urgent(row({ status: 'reviewing', urgent: true }))?.disabled).toBe(true)
    expect(urgent(row({ status: 'reviewing', urgent: false }))?.disabled).toBe(false)
    const exempt = rowActions(row({ perfExemptUsed: 1 }), account).find(
      (a) => a.key === 'perfExempt'
    )
    expect(exempt?.disabled).toBe(true)
  })

  it('已上架：定价调整只对钻石与绿宝石，免审弱下架看当日额度', () => {
    expect(keys(row({ status: 'online' }))).toEqual(
      expect.arrayContaining(['update', 'adjustPrice', 'exemptWeakOffline', 'viewData'])
    )
    expect(keys(row({ status: 'online', priceType: 'free' }))).not.toContain('adjustPrice')
    expect(keys(row({ status: 'online' }), { ...account, weakOfflineRemain: 0 })).not.toContain(
      'exemptWeakOffline'
    )
  })

  it('审核通过：上架或弱下架的名称与操作端', () => {
    const accepted = row({
      status: 'accepted',
      syncPc: true,
      weakOffline: true,
      pcWeakOffline: false
    })
    expect(saleKey(accepted, account)).toBe('weakOfflinePe')
    expect(salePlatform(accepted, account)).toBe('pe')
    expect(saleKey(accepted, { ...account, canSyncPc: false })).toBe('weakOffline')
    expect(salePlatform(accepted, { ...account, canSyncPc: false })).toBeNull()
    expect(saleKey(row({ status: 'accepted' }), account)).toBe('online')
  })
})

describe('定价档位', () => {
  const ranks = [160, 40, 100, 60].map((price) => ({ price, canDiscount: true, minDiscount: 50 }))

  it('按价格编号，只给出当前档位上下各一档；未设置时给出全部', () => {
    expect(rankOptions(ranks, 2)).toEqual([
      { value: 3, n: 2, price: 60 },
      { value: 2, n: 3, price: 100 },
      { value: 0, n: 4, price: 160 }
    ])
    expect(rankOptions(ranks, -100)).toHaveLength(4)
  })

  it('渠道价不得低于官方价', () => {
    expect(validateRankForm(true, { price: 100, rank: 2 }, { price: 60, rank: 3 })).toBe(
      'listing.dialogs.price.channelLow'
    )
    expect(validateRankForm(false, { price: 100, rank: null }, null)).toBeNull()
  })
})
