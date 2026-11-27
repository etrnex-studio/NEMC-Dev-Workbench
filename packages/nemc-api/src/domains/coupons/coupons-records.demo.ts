/** 推广券与折扣券活动的演示数据：覆盖每种状态，全部虚构。 */

const DAY = 86_400_000
const seconds = (ms: number): number => Math.floor(ms / 1000)

/** 可推广的作品：ID、名称、不能推广的原因（空串表示可选）。 */
export const CANDIDATES: readonly (readonly [string, string, string])[] = [
  ['demo-item-201', '方块工坊', ''],
  ['demo-item-202', '红石实验室', ''],
  ['demo-item-203', '星空小屋', '作品未上架'],
  ['demo-item-204', '末地远征', ''],
  ['demo-item-205', '像素花园', '该作品本周期已在推广'],
  ['demo-item-212', '冰雪王国', '']
]

/** 推广效果：有数据的记录给出完整倍数，其余只给基本信息。 */
export function effectOf(row: {
  coupon_id: string
  item_name: string
  start_time: number
  have_used_data: boolean
}): Record<string, unknown> {
  const base = {
    coupon_id: row.coupon_id,
    item_name: row.item_name,
    start_time: row.start_time,
    coupon_type: 'month',
    expire_date: row.start_time + 30 * 86_400
  }
  if (!row.have_used_data) return base
  const better = row.coupon_id.endsWith('2')
  return {
    ...base,
    shown_up_rate: better ? 2.4 : 1.6,
    diamond_amount_up_rate: better ? 1.8 : 0,
    exposure_quality: better ? '优于' : '劣于',
    click_up_rate: better ? 1.3 : 0.8,
    buy_up_rate: better ? 1.1 : 0.9,
    diamond_up_rate: better ? 1.2 : 0.7,
    used_desc: '数据统计口径：推广周期内推荐位的曝光、点击与购买。'
  }
}

export interface CouponActivitySeed {
  activity_id: string
  activity_name: string
  activity_instruction: string
  begin_at: number
  end_at: number
  min_discount: number
  max_discount: number
  effect_type: string
  allow_items: { item_id: string; item_name: string; pri_type: number; sub_type: number }[]
  apply: { discount: number; status: string } | null
}

const at = (day: number): number => seconds(Date.now() + day * DAY)

/** 未参与、已提交、未能参与、即将生效、已生效各一个。 */
export function couponActivitySeeds(): CouponActivitySeed[] {
  const base = (
    [id, name, days]: readonly [string, string, readonly [number, number]],
    patch: Partial<CouponActivitySeed> = {}
  ): CouponActivitySeed => ({
    activity_id: id,
    activity_name: name,
    activity_instruction: `${name}期间，参与模组以所填折扣出售；提交后不可撤销，由平台审核。`,
    begin_at: at(days[0]),
    end_at: at(days[1]),
    min_discount: 5,
    max_discount: 9.5,
    effect_type: 'all',
    allow_items: [],
    apply: null,
    ...patch
  })
  return [
    base(['CA1', '双十二钻石折扣季', [5, 12]]),
    base(['CA2', '会员专享折扣', [8, 15]], {
      effect_type: 'vip',
      min_discount: 7,
      max_discount: 9,
      allow_items: [
        { item_id: 'demo-item-201', item_name: '方块工坊', pri_type: 2, sub_type: 21 },
        { item_id: 'demo-item-202', item_name: '红石实验室', pri_type: 2, sub_type: 22 }
      ],
      apply: { discount: 8.5, status: 'reviewing' }
    }),
    base(['CA3', '粉丝回馈周', [-2, 5]], {
      effect_type: 'fans',
      apply: { discount: 7, status: 'accept' }
    }),
    base(['CA4', '周年庆折扣', [3, 10]], {
      allow_items: [{ item_id: 'demo-item-204', item_name: '末地远征', pri_type: 1, sub_type: 11 }],
      apply: { discount: 6, status: 'reject' }
    }),
    base(['CA5', '元旦限时折扣', [20, 27]], { apply: { discount: 8, status: 'accept' } })
  ]
}
