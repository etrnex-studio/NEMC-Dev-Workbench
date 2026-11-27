import type { DemoRoute } from '../../demo/demo-router'
import { reject } from '../../demo/demo-router'
import {
  getIncomes,
  getIncomesDetail,
  putIncomesAppeal,
  putIncomesApply,
  putIncomesExpress
} from '../../endpoints/endpoints.gen'
import { asArray, asRecord, readNumber, readString } from '../../mapping/read'

type Raw = Record<string, unknown>

interface Seed {
  readonly status: string
  readonly settle: number
  readonly type: string
  readonly income: number
  readonly available: number
  readonly express?: boolean
  readonly failReason?: string
  readonly extra?: Raw
}

const owned = 'individual_owned'
const withhold = 'individual_withhold'

/** 手机端各月的结算情形：下标 0 为最近一个完整月份，覆盖每种状态与按钮条件。 */
const PE_SEEDS: readonly Seed[] = [
  { status: 'init', settle: 0, type: owned, income: 1520, available: 2310.5 },
  { status: 'applying', settle: 1, type: owned, income: 980.3, available: 1850.2 },
  { status: 'applying', settle: 2, type: owned, income: 1102.8, available: 1102.8, express: true },
  {
    status: 'fail',
    settle: 2,
    type: owned,
    income: 1325,
    available: 1325,
    failReason: '发票抬头与结算主体不一致'
  },
  {
    status: 'pay_fail',
    settle: 5,
    type: withhold,
    income: 1680,
    available: 1680,
    failReason: '收款账户状态异常'
  },
  {
    status: 'need_modify',
    settle: 6,
    type: withhold,
    income: 1210.4,
    available: 1210.4,
    failReason: '结算信息待更正'
  },
  {
    status: 'pay_success',
    settle: 4,
    type: owned,
    income: 2045.6,
    available: 2045.6,
    extra: { pay_punish_fee: '35.50', total_punish_fee: '50.00' }
  },
  { status: 'pay_success', settle: 4, type: owned, income: 1876.25, available: 1876.25 },
  { status: 'pay_success', settle: 4, type: owned, income: 1433.1, available: 1433.1 },
  { status: 'pay_success', settle: 4, type: owned, income: 1688, available: 1688 },
  { status: 'pay_success', settle: 4, type: owned, income: 1294.7, available: 1294.7 },
  { status: 'pay_success', settle: 4, type: owned, income: 1107.9, available: 1107.9 }
]

/** 电脑端：null 表示该月没有电脑端记录。 */
const PC_SEEDS: readonly (Seed | null)[] = [
  { status: 'init', settle: 0, type: withhold, income: 210, available: 320 },
  null,
  {
    status: 'fail',
    settle: 5,
    type: withhold,
    income: 1200,
    available: 1200,
    failReason: '收款信息有误'
  },
  { status: 'applying', settle: 1, type: withhold, income: 1040, available: 1040 },
  null,
  { status: 'pay_success', settle: 4, type: withhold, income: 1150, available: 1150 },
  { status: 'reviewing', settle: 1, type: withhold, income: 860, available: 860 },
  null,
  { status: 'pay_success', settle: 4, type: withhold, income: 1018.6, available: 1018.6 },
  null,
  null,
  null
]

const money = (n: number): string => n.toFixed(2)
const pad = (n: number): string => String(n).padStart(2, '0')

/** 相对当前时间的月份 YYYYMM；offset 为 -1 时是正在进行的本月。 */
function monthKey(offset: number): string {
  const now = new Date()
  const d = new Date(now.getFullYear(), now.getMonth() - 1 - offset, 1)
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}`
}

const applyTime = (month: string): string => `${month.slice(0, 4)}-${month.slice(4, 6)}-05 10:20:00`

function amounts(seed: Seed, platform: string, index: number): Raw {
  const incentive = index % 3 === 0 ? 50 : 0
  const tax = seed.type === withhold ? seed.income * 0.08 : 0
  return {
    income: money(seed.income),
    available_income: money(seed.available),
    total_diamond: Math.round(seed.income * 170),
    incentive_income: money(incentive),
    developer_share: money(seed.income - incentive),
    tax: money(tax),
    play_plan_income: platform === 'pe' ? money(index * 1.5) : '0',
    total_usage_price: platform === 'pe' ? money(index * 2.25) : '0',
    exchange_rate: 0.01,
    pay_punish_fee: '0',
    total_punish_fee: '0',
    punish_detail: []
  }
}

function toRow(seed: Seed, platform: string, index: number): Raw {
  const month = monthKey(index)
  return {
    ...amounts(seed, platform, index),
    data_month: month,
    platform,
    _id: `demo-inc-${month}-${platform}`,
    apply_time: seed.status === 'init' ? '' : applyTime(month),
    available_detail: [{ data_month: month, income: money(seed.income) }],
    refund_detail: [],
    status: seed.status,
    fail_reason: seed.failReason ?? '',
    express_id: seed.express ? 'SF1234567890' : '',
    settle_status: seed.settle,
    type: seed.type,
    invoice: [],
    ...seed.extra
  }
}

/** 本月尚未出账：金额为空，界面显示“待出”。 */
function pendingRow(): Raw {
  const month = monthKey(-1)
  return {
    data_month: month,
    platform: 'pe',
    _id: `demo-inc-${month}-pe`,
    apply_time: '',
    status: 'init',
    settle_status: 0,
    type: owned,
    income: '',
    available_income: '',
    total_diamond: '',
    incentive_income: '',
    tax: '',
    play_plan_income: '0',
    total_usage_price: '0'
  }
}

function seedRows(): Raw[] {
  const rows = [pendingRow()]
  PE_SEEDS.forEach((seed, i) => {
    rows.push(toRow(seed, 'pe', i))
    const pc = PC_SEEDS[i]
    if (pc) rows.push(toRow(pc, 'pc', i))
  })
  const latest = rows[1]
  if (latest) {
    // 最近一个月：累计可结算含上月未结算部分，并有一笔应急退款扣除
    latest['available_detail'] = [
      { data_month: monthKey(1), income: '790.50' },
      { data_month: monthKey(0), income: '1520.00' }
    ]
    latest['refund_detail'] = [{ item_id: '10000001', refund_diamond: '12.00' }]
  }
  const fined = rows.find((r) => r['pay_punish_fee'] === '35.50')
  if (fined) {
    fined['punish_detail'] = [
      { item_id: '10000001', punish_money: '30.00' },
      { item_id: '10000002', punish_money: '20.00' }
    ]
  }
  return rows
}

function page(rows: readonly Raw[], query: URLSearchParams) {
  const desc = query.get('order') !== 'ASC'
  const sorted = [...rows].sort((a, b) => {
    const byMonth = readString(a['data_month']).localeCompare(readString(b['data_month']))
    if (byMonth !== 0) return desc ? -byMonth : byMonth
    return readString(a['platform']) === 'pe' ? -1 : 1
  })
  const start = readNumber(query.get('start'))
  const span = readNumber(query.get('span'), 10)
  return { incomes: sorted.slice(start, start + span), count: rows.length }
}

function detail(row: Raw): Raw {
  const income = readNumber(row['income'])
  const tax = readNumber(row['tax'])
  return {
    total_diamond: row['total_diamond'],
    income: row['income'],
    incentive_income: row['incentive_income'],
    tax: row['tax'],
    tax_income: money(income - tax),
    type: row['type'],
    developer_share: row['developer_share'],
    exchange_rate: row['exchange_rate'],
    available_income: row['available_income'],
    tech_service_fee: row['status'] === 'pay_success' ? 12.5 : 0,
    adjust_money: row['pay_punish_fee'] === '35.50' ? 35.5 : 0,
    correct_tax_income: '',
    fail_reason: row['fail_reason']
  }
}

const canApply = (row: Raw): boolean =>
  ['init', 'fail'].includes(readString(row['status'])) ||
  (row['settle_status'] === 5 && row['type'] === withhold)

function apply(rows: Raw[], body: unknown) {
  const b = asRecord(body)
  const id = readString(asArray(b['income_id'])[0])
  const row = rows.find((r) => r['_id'] === id)
  if (!row || !canApply(row)) return reject('status_error', '当前状态无法结算')
  const invoices = asArray(b['invoice'])
  if (row['status'] === 'init' && row['type'] !== withhold && invoices.length === 0) {
    return reject('invoice_required', '请上传电子发票')
  }
  const now = new Date()
  Object.assign(row, {
    status: 'applying',
    settle_status: 1,
    fail_reason: '',
    invoice: invoices,
    apply_time: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:00`
  })
  return {}
}

function express(rows: Raw[], id: string | undefined, body: unknown) {
  const row = rows.find((r) => r['_id'] === id)
  const value = readString(asRecord(body)['express_id'])
  if (!row || row['status'] !== 'applying' || row['express_id']) {
    return reject('status_error', '当前状态无法提交快递单号')
  }
  if (!/^\w{8,20}$/.test(value)) return reject('invalid_express', '快递单号格式不正确')
  row['express_id'] = value
  return {}
}

/** 收益结算的演示：可变状态放在闭包中，申请结算与快递单号会改变对应记录。 */
export function settlementDemoRoutes(): DemoRoute[] {
  const rows = seedRows()
  const find = (id: string | undefined) => rows.find((r) => r['_id'] === id)
  return [
    { method: 'GET', path: getIncomes.path(), handle: ({ query }) => page(rows, query) },
    {
      method: 'GET',
      path: getIncomesDetail.path(':id'),
      handle: ({ params }) => {
        const row = find(params['id'])
        return row ? detail(row) : reject('not_found', '结算记录不存在')
      }
    },
    { method: 'PUT', path: putIncomesApply.path(), handle: ({ body }) => apply(rows, body) },
    {
      method: 'PUT',
      path: putIncomesExpress.path(':id'),
      handle: ({ params, body }) => express(rows, params['id'], body)
    },
    {
      method: 'PUT',
      path: putIncomesAppeal.path(':id'),
      handle: ({ params, body }) =>
        find(params['id']) && readString(asRecord(body)['detail']).length >= 8
          ? {}
          : reject('invalid_appeal', '申诉内容不完整')
    }
  ]
}
