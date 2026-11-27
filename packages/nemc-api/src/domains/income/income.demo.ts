import type { DemoRoute } from '../../demo/demo-router'
import { raw } from '../../demo/demo-router'
import {
  getAdvIncomesList,
  getIncomesList,
  getLobbyIncomesList,
  getOrderDetail
} from '../../endpoints/endpoints.gen'
import { readNumber, readString } from '../../mapping/read'
import { settlementDemoRoutes } from './settlement.demo'

type Raw = Record<string, unknown>

const DAY = 86_400_000

/** 演示账号在 users/me 中与结算有关的标记：需要先同意激励协议，不在提现白名单。 */
export const INCOME_DEMO_ACCOUNT = {
  agreement: { bonus_agreement: true },
  urs_in_income_white_list: false,
  income_info_review: ''
} as const

/** 收益页用到的运营配置（setting/common 的 name → setting）。 */
export const INCOME_DEMO_SETTINGS = {
  income_instruction: {
    personal_income_tax_desc: JSON.stringify({
      desc: '<p>演示说明：每月 10 日后出账，累计可结算收益满 1000 元可申请结算。</p>'
    }),
    order_introduction: '<p>演示说明：订单数据于次日更新，退款订单会在订单状态中标注。</p>'
  },
  game_usage_setting: { month_usage_cost: '1' }
} as const

/** 商品：名称、价格类型、价格；钻石商品出现得更多。 */
const PRODUCTS: readonly (readonly [string, string, number])[] = [
  ['演示礼包', 'diamond', 30],
  ['演示皮肤', 'diamond', 60],
  ['演示道具', 'point', 200],
  ['演示坐骑', 'diamond', 120],
  ['新手礼包', 'gift', 0],
  ['演示称号', 'diamond', 15],
  ['免费体验', 'free', 0],
  ['演示药水', 'point', 80],
  ['纪念徽章', 'nosale', 0]
]

const seedOf = (id: string): number => [...id].reduce((s, c) => s + c.charCodeAt(0), 0)

function refundText(n: number): string {
  if (n % 29 === 0) return '已退款'
  return n % 17 === 0 ? '退款中' : '正常'
}

function demoOrder(at: number, n: number, share: boolean): Raw {
  const [name, priceType, price] = PRODUCTS[n % PRODUCTS.length] ?? PRODUCTS[0] ?? ['', '', 0]
  return {
    app_orderid: `DEMO-${Math.floor(at / 1000)}`,
    create_time: at,
    ship_time: at + 60_000,
    app_uid: String(50_000_000 + n),
    price_type: priceType,
    price,
    discount: n % 5 === 0 ? '8折' : '无折扣',
    purchase_limit: n % 4 === 0 ? 1 : -1,
    point: price,
    point_type: priceType === 'diamond' ? '钻石' : '绿宝石',
    refund_status: refundText(n),
    product_name: name,
    ...(share ? { share_rate: '70%', share_diamonds: Math.round(price * 0.7) } : {})
  }
}

/** 近 400 天的虚构订单；ID 字符和为偶数的资源带分成比例，用来覆盖两种表头。 */
function ordersOf(itemId: string): Raw[] {
  const seed = seedOf(itemId)
  const noon = new Date()
  noon.setHours(12, 0, 0, 0)
  const rows: Raw[] = []
  for (let d = 399; d >= 0; d -= 1) {
    if ((d + seed) % 3 === 0) continue
    const n = d * 3 + (seed % 7)
    rows.push(demoOrder(noon.getTime() - d * DAY + (n % 5) * 3_600_000, n, seed % 2 === 0))
  }
  return rows
}

const REFUND_FILTER: Readonly<Record<string, string>> = { '309': '退款中', '310': '已退款' }

// 订单行不含昵称；演示中由玩家 ID 推出昵称，供“玩家昵称”筛选
const nicknameOf = (row: Raw): string => `演示玩家${(readNumber(row['app_uid']) - 50_000_000) % 20}`

function matchesLobby(row: Raw, query: URLSearchParams): boolean {
  const has = (value: string, key: string) => value.includes(query.get(key) ?? '')
  return (
    has(readString(row['app_orderid']), 'app_orderid') &&
    has(readString(row['app_uid']), 'app_uid') &&
    has(nicknameOf(row), 'nickname') &&
    has(readString(row['product_name']), 'product_name')
  )
}

function filterOrders(rows: readonly Raw[], query: URLSearchParams): Raw[] {
  const begin = Date.parse(query.get('begin_time') ?? '')
  const end = Date.parse(query.get('end_time') ?? '')
  const refund = REFUND_FILTER[query.get('refund_status') ?? '']
  return rows.filter((r) => {
    const at = readNumber(r['create_time'])
    if (at < begin || at > end) return false
    if (refund && r['refund_status'] !== refund) return false
    return matchesLobby(r, query)
  })
}

function exportCsv(rows: readonly Raw[], query: URLSearchParams) {
  const start = readNumber(query.get('start'))
  const span = readNumber(query.get('span'), 15)
  const lines = rows
    .slice(start, start + span)
    .map((r) =>
      [r['app_orderid'], r['app_uid'], r['price_type'], r['point'], r['product_name']].join(',')
    )
  const csv = `${String.fromCharCode(0xfeff)}订单ID,玩家ID,价格类型,消费金额,消费物品\n${lines.join('\n')}\n`
  return raw(csv, 'text/csv; charset=utf-8', {
    'Content-Disposition': 'attachment; filename="incomes.csv"'
  })
}

function orders(itemId: string | undefined, query: URLSearchParams) {
  const rows = filterOrders(ordersOf(itemId ?? ''), query)
  if (query.get('export') === 'true') return exportCsv(rows, query)
  const valid = rows.filter((r) => r['refund_status'] !== '已退款')
  const sum = (type: string) =>
    valid.filter((r) => r['point_type'] === type).reduce((s, r) => s + readNumber(r['point']), 0)
  return {
    orders: rows,
    count: rows.length,
    total_diamonds: sum('钻石'),
    total_points: sum('绿宝石')
  }
}

/** 订单 ID 中带有下单时间（秒）；退款事件没有发生记录。 */
function orderEvents(orderId: string | undefined) {
  const seconds = Number((orderId ?? '').split('-')[1]) || 0
  return {
    data: [
      { event_name: '下单', time: seconds },
      { event_name: '支付', time: seconds + 30 },
      { event_name: '发货', time: seconds + 60 },
      { event_name: '退款', time: null }
    ]
  }
}

const ADV_PLANS = [
  { item_id: '90000101', item_name: '演示广告计划甲', adv_start_time: 1_735_689_600 },
  { item_id: '90000102', item_name: '演示广告计划乙', adv_start_time: 1_746_057_600 }
] as const

/** 两个广告计划近 12 个月的数据；最近一个月尚未计算收益（价值与收益为 0）。 */
function advRows(): Raw[] {
  const now = new Date()
  return ADV_PLANS.flatMap((plan, p) =>
    Array.from({ length: 12 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 1 - i, 1)
      const watch = 52_000 - i * 2_100 + p * 9_000
      const cpm = i === 0 ? 0 : 0.012 + p * 0.003
      return {
        ...plan,
        data_month: `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`,
        month_watch_times: watch,
        month_down_times: Math.round(watch / 65),
        month_cpm_value: cpm,
        month_income: Number((watch * cpm).toFixed(2))
      }
    })
  )
}

function advPage(query: URLSearchParams) {
  const id = query.get('item_id') ?? ''
  const name = query.get('item_name') ?? ''
  const sort = query.get('sort') ?? 'item_id'
  const sign = query.get('order') === 'ASC' ? 1 : -1
  const rows = advRows()
    .filter(
      (r) => readString(r['item_id']).includes(id) && readString(r['item_name']).includes(name)
    )
    .sort((a, b) => sign * String(a[sort]).localeCompare(String(b[sort]), 'zh', { numeric: true }))
  const start = readNumber(query.get('start'))
  const span = readNumber(query.get('span'), 10)
  return { data: rows.slice(start, start + span), count: rows.length }
}

/** 收益管理的演示数据：收益统计、订单详情、广告收益与收益结算。 */
export function incomeDemoRoutes(): DemoRoute[] {
  return [
    {
      method: 'GET',
      path: getIncomesList.path('pe', ':id'),
      handle: ({ params, query }) => orders(params['id'], query)
    },
    {
      method: 'GET',
      path: getLobbyIncomesList.path('lobby_incomes', ':id'),
      handle: ({ params, query }) => orders(params['id'], query)
    },
    {
      method: 'GET',
      path: getOrderDetail.path('lobby_incomes', ':id', ':order'),
      handle: ({ params }) => orderEvents(params['order'])
    },
    { method: 'GET', path: getAdvIncomesList.path(), handle: ({ query }) => advPage(query) },
    ...settlementDemoRoutes()
  ]
}
