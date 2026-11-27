/** 收益管理的只读工具：按月的收益结算与一个作品的订单统计；结算申请、发票与申诉不提供。 */
import { z } from 'zod'
import { isOk, mapOk } from '@workbench/shared'
import type {
  IncomeOrder,
  IncomeOrders,
  SettlementCell,
  SettlementStatus
} from '../../../../../shared/dto/income'
import { defineTool } from '../define'
import { itemId } from '../platform/platform.tools'
import { dateArg, localDay, localMidnight, localTime, resolveRange } from './stats-range'
import { omit, pageQuery } from '../views'

const STATUS_TEXT: Readonly<Record<SettlementStatus, string>> = {
  init: '未结算',
  fail: '结算失败',
  applying: '结算中',
  pay_success: '已打款',
  pay_fail: '打款失败',
  need_modify: '结算信息待更正',
  other: '其他'
}

const cellOf = (c: SettlementCell | null) =>
  c && { ...omit(c, ['expressId', 'invoiceMethod']), statusText: STATUS_TEXT[c.status] }

const SETTLEMENT_SPAN = 12

export const incomeSettlements = defineTool({
  name: 'income_settlements',
  group: 'data',
  risk: 'read',
  title: '收益结算',
  description: `收益管理的“收益结算”：按月的结算记录，pe 为手机版、pc 为电脑版（没有的一侧为 null）。金额单位为元：income 当月收益、availableIncome 现金收益、developerShare 开发者分成、incentiveIncome 优惠津贴、tax 税费、penaltyPaid 与 penalties 扣费；totalDiamond 为消耗钻石数；status 为结算状态。每页 ${SETTLEMENT_SPAN} 个月，从近到远。给 settlementId（取自记录的 id）时读取这一条的收益详情（技术服务费、扣款与实际收益 correctTaxIncome 或 taxIncome）。不读取收款、银行卡与实名信息；申请结算、上传发票与申诉请用户在工作台操作。`,
  input: {
    settlementId: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,64}$/)
      .optional()
      .describe('结算记录的 id'),
    page: z.number().int().min(1).max(100).default(1).describe('页码，从 1 开始')
  },
  async run(args, { call }) {
    if (args.settlementId) {
      return call('income:settlement-detail', { id: args.settlementId })
    }
    const page = await call('income:settlements', {
      ...pageQuery(args.page, SETTLEMENT_SPAN),
      order: 'DESC'
    })
    return mapOk(page, (p) => ({
      total: p.total,
      months: p.items.map((m) => ({ month: m.month, pe: cellOf(m.pe), pc: cellOf(m.pc) }))
    }))
  }
})

/** 订单统计：每日合计、联机大厅按商品合计、退款情况与最近的订单（不含玩家 ID）。 */
function ordersView(o: IncomeOrders, latest: number) {
  const days = new Map<string, { orders: number; diamonds: number; emeralds: number }>()
  const products = new Map<string, number>()
  for (const order of o.orders) {
    const time = order.shippedAt ?? order.createdAt
    const day = time === null ? '未知' : localTime(time).slice(0, 10)
    const d = days.get(day) ?? { orders: 0, diamonds: 0, emeralds: 0 }
    d.orders += 1
    if (order.currency === 'diamond') d.diamonds += order.amount
    else d.emeralds += order.amount
    days.set(day, d)
    if (order.productName) {
      products.set(order.productName, (products.get(order.productName) ?? 0) + order.amount)
    }
  }
  const count = (state: IncomeOrder['refundState']) =>
    o.orders.filter((x) => x.refundState === state).length
  return {
    orderCount: o.total,
    totalDiamonds: o.totalDiamonds,
    totalEmeralds: o.totalPoints,
    refunds: { refunding: count('refunding'), refunded: count('refunded') },
    daily: {
      columns: ['date', 'orders', 'diamonds', 'emeralds'],
      rows: [...days]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([d, v]) => [d, v.orders, v.diamonds, v.emeralds])
    },
    ...(products.size > 0
      ? {
          products: [...products]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 20)
            .map(([name, amount]) => ({ name, amount }))
        }
      : {}),
    latest: [...o.orders]
      .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
      .slice(0, latest)
      .map(orderOf)
  }
}

const orderOf = (o: IncomeOrder) => ({
  ...omit(o, ['playerId', 'createdAt', 'shippedAt', 'refundStatus']),
  time: o.shippedAt === null ? null : localTime(o.shippedAt)
})

const REFUND_FILTER = { all: undefined, refunding: 309, refunded: 310 } as const

export const incomeOrders = defineTool({
  name: 'income_orders',
  group: 'data',
  risk: 'read',
  title: '订单统计',
  description:
    '收益管理的“收益统计”：一个作品在日期范围内的订单。给出订单数、钻石与绿宝石总额、退款中与已退款的数量、每日合计、联机大厅按商品的合计，以及最近的订单（时间、商品、价格类型、金额、币种、分成比例与分成金额、退款状态；不含玩家 ID）。订单当天就有；日期范围最多 180 天，默认最近 30 天到今天。',
  input: {
    kind: z.enum(['pe', 'lobby']).default('pe').describe('pe 模组（默认）、lobby 联机大厅商品'),
    itemId,
    from: dateArg.describe('开始日期 YYYY-MM-DD'),
    to: dateArg.describe('结束日期 YYYY-MM-DD；不填为今天'),
    refundStatus: z.enum(['all', 'refunding', 'refunded']).default('all'),
    latest: z.number().int().min(0).max(100).default(20).describe('列出最近多少笔订单')
  },
  async run(args, { call }) {
    // 网页端的快捷选项最长为半年
    const range = resolveRange(args, { maxDays: 180 }, { defaultDays: 31, includeToday: true })
    if (!isOk(range)) return range
    const refundStatus = REFUND_FILTER[args.refundStatus]
    const orders = await call('income:orders', {
      kind: args.kind,
      itemId: args.itemId,
      from: localMidnight(range.value.from),
      to: localMidnight(range.value.to),
      ...(refundStatus ? { refundStatus } : {})
    })
    return mapOk(orders, (o) => ({
      range: range.value,
      today: localDay(0),
      ...ordersView(o, args.latest)
    }))
  }
})
