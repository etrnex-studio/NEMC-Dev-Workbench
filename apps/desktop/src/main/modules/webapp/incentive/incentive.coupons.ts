import type { CouponActivity, ListingConsts, NemcClient } from '@workbench/nemc-api'
import { isOk, mapOk, ok, type Result } from '@workbench/shared'
import type {
  CouponActivityView,
  CouponOverview,
  CouponUseContext
} from '../../../../shared/dto/incentive'

/** 推广券页头部的计数，两个列表都必须成功。 */
export async function loadCouponOverview(client: NemcClient): Promise<Result<CouponOverview>> {
  const [coupons, usages] = await Promise.all([
    client.coupons.coupons({ start: 0, span: 12 }),
    client.coupons.usages({ start: 0, span: 10 })
  ])
  if (!isOk(coupons)) return coupons
  if (!isOk(usages)) return usages
  return ok({
    couponCount: coupons.value.total,
    recordCount: usages.value.total,
    usingCount: usages.value.using
  })
}

/** 使用推广券弹窗：网页端一次取 999 张券供选择。 */
export async function loadUseContext(client: NemcClient): Promise<Result<CouponUseContext>> {
  const coupons = await client.coupons.coupons({ start: 0, span: 999 })
  return mapOk(coupons, (page) => ({ coupons: page.items }))
}

// 名称表里找不到时显示原始编号，避免整格空白
const nameIn = (table: Readonly<Record<number, string>>, id: number): string =>
  id ? (table[id] ?? String(id)) : ''

const toActivityView = (a: CouponActivity, consts: ListingConsts | null): CouponActivityView => ({
  ...a,
  items: a.items.map((i) => ({
    itemId: i.itemId,
    itemName: i.itemName,
    typeName: nameIn(consts?.types ?? {}, i.priType),
    subTypeName: nameIn(consts?.subTypes ?? {}, i.subType)
  }))
})

/** 折扣券活动；资源类型名称取 mc_consts，读取失败时显示编号。 */
export async function loadCouponActivities(
  client: NemcClient
): Promise<Result<CouponActivityView[]>> {
  const [activities, consts] = await Promise.all([
    client.coupons.activities(),
    client.listing.consts()
  ])
  if (!isOk(activities)) return activities
  const table = isOk(consts) ? consts.value : null
  return ok(activities.value.map((a) => toActivityView(a, table)))
}
