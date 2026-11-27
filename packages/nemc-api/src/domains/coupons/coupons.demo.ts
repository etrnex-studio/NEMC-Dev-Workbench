import { reject, pass, type DemoRoute } from '../../demo/demo-router'
import {
  getApplyContent,
  getCouponActivity,
  getCouponDetail,
  getPromotionCoupon,
  getPromotionCouponRecord,
  joinCouponActivity,
  postUseCoupon
} from '../../endpoints/endpoints.gen'
import { asArray, asRecord, readNumber, readString } from '../../mapping/read'
import { couponActivitySeeds, CANDIDATES, effectOf } from './coupons-records.demo'

const DAY = 86_400_000
const WEEK = 7 * DAY
const seconds = (ms: number): number => Math.floor(ms / 1000)

/** 推广券页的运营配置（setting/common 的 promotion_coupon_setting），文案为虚构。 */
export const COUPONS_DEMO_SETTINGS = {
  promotion_coupon_setting: {
    no_coupon_instruction: '<p>作品推广券来自月度能力贡献奖励，达到奖励档位后自动发放。</p>',
    coupon_instruction:
      '<p>使用作品推广券可以让作品在一周内获得额外的推荐曝光，每张券对应一个推广周期。</p>',
    coupon_use_instruction:
      '<p>推广周期从所选周六开始，持续 7 天；同一作品同一周期只能使用一次推广。</p>'
  }
} as const

interface CouponRow {
  coupon_id: string
  coupon_name: string
  coupon_desc: string
  coupon_type: string
  expire_date: number
}

interface UsageRow {
  coupon_id: string
  item_name: string
  start_time: number
  have_used_data: boolean
}

function coupons(): CouponRow[] {
  return Array.from({ length: 15 }, (_, i) => ({
    coupon_id: `CP${String(i + 1).padStart(3, '0')}`,
    coupon_name: '作品推广券',
    coupon_desc: '月度能力贡献奖励：为一个作品增加一周推荐曝光',
    coupon_type: 'month',
    // 前两张 30 天内过期，界面标为“即将过期”
    expire_date: seconds(Date.now() + (i < 2 ? 10 + i * 8 : 40 + i * 6) * DAY)
  }))
}

/** 等待中、曝光中、已完成待发送各一条，已完成（有效果数据）两条。 */
const USAGES: readonly (readonly [string, string, number, boolean])[] = [
  ['PT1005', '冰雪王国', 9, false],
  ['PT1004', '方块工坊', -2, false],
  ['PT1003', '红石实验室', -10, false],
  ['PT1002', '星空小屋', -18, true],
  ['PT1001', '末地远征', -33, true]
]

function usages(): UsageRow[] {
  return USAGES.map(([id, name, startDay, data]) => ({
    coupon_id: id,
    item_name: name,
    start_time: seconds(Date.now() + startDay * DAY),
    have_used_data: data
  }))
}

const pageOf = <T>(list: readonly T[], query: URLSearchParams): T[] => {
  const start = readNumber(query.get('start'))
  return list.slice(start, start + readNumber(query.get('span'), 10))
}

/** 我的推广券与使用记录；使用推广券时扣掉所选的券并新增一条“等待中”的记录。 */
function couponState() {
  let available = coupons()
  const used = usages()
  const exposing = (u: UsageRow) => {
    const start = u.start_time * 1000
    return Date.now() >= start && Date.now() <= start + 6 * DAY
  }
  return {
    list: (query: URLSearchParams) => ({ count: available.length, data: pageOf(available, query) }),
    records: (query: URLSearchParams) => ({
      count: used.length,
      using_count: used.filter(exposing).length,
      data: pageOf(used, query)
    }),
    effect: (id: string | undefined) => {
      const row = used.find((u) => u.coupon_id === id)
      return row ? effectOf(row) : reject('not_found', '推广记录不存在')
    },
    use: (body: unknown) => {
      const b = asRecord(body)
      const ids = asArray(b['coupon_ids']).map((v) => readString(v))
      const start = readNumber(b['start_time']) * 1000
      if (ids.length === 0) return reject('fail', '请至少选择一个推广券')
      if (start - WEEK <= Date.now()) return reject('fail', '推广开始日期不可用')
      const item = CANDIDATES.find(([id]) => id === readString(b['promotion_item_id']))
      if (!item || item[2]) return reject('fail', '该作品不能使用推广券')
      available = available.filter((c) => !ids.includes(c.coupon_id))
      const id = `PT${1000 + used.length + 1}`
      used.unshift({
        coupon_id: id,
        item_name: item[1],
        start_time: start / 1000,
        have_used_data: false
      })
      return {}
    }
  }
}

function candidates(query: URLSearchParams) {
  // 与推广位的内容搜索同一路径，按 scene 分流
  if (query.get('scene') !== 'promotion_coupon') return pass()
  const keyword = query.get('item_name') ?? ''
  const list = CANDIDATES.filter(([, name]) => name.includes(keyword))
  return {
    count: list.length,
    item: pageOf(list, query).map(([item_id, item_name, reject_reason]) => ({
      item_id,
      item_name,
      reject_reason
    }))
  }
}

function couponRoutes(): DemoRoute[] {
  const state = couponState()
  return [
    { method: 'GET', path: getPromotionCoupon.path(), handle: ({ query }) => state.list(query) },
    {
      method: 'GET',
      path: getPromotionCouponRecord.path(),
      handle: ({ query }) => state.records(query)
    },
    {
      method: 'GET',
      path: getCouponDetail.path(':id'),
      handle: ({ params }) => state.effect(params['id'])
    },
    { method: 'POST', path: postUseCoupon.path(), handle: ({ body }) => state.use(body) },
    {
      method: 'GET',
      path: getApplyContent.path(':category'),
      handle: ({ query }) => candidates(query)
    }
  ]
}

function activityRoutes(): DemoRoute[] {
  const activities = couponActivitySeeds()
  return [
    {
      method: 'GET',
      path: getCouponActivity.path(),
      handle: () => ({ coupon_activities: activities })
    },
    {
      method: 'POST',
      path: joinCouponActivity.path(),
      handle: ({ body }) => {
        const b = asRecord(body)
        const a = activities.find((x) => x.activity_id === readString(b['activity_id']))
        if (!a) return reject('not_found', '活动不存在')
        if (a.apply) return reject('fail', '已提交过该活动')
        const discount = readNumber(b['discount'], Number.NaN)
        if (!(discount >= a.min_discount && discount <= a.max_discount)) {
          return reject('fail', '折扣不在活动区间内')
        }
        a.apply = { discount, status: 'reviewing' }
        return {}
      }
    }
  ]
}

/** 作品推广券与折扣券活动的演示平台。 */
export function couponsDemoRoutes(): DemoRoute[] {
  return [...couponRoutes(), ...activityRoutes()]
}
