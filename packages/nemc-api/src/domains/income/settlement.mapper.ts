import { asArray, asRecord, readNumber, readString, type Page, type Raw } from '../../mapping/read'
import { readAmount } from './income.mapper'
import type {
  InvoiceMethod,
  SettlementCell,
  SettlementDeduction,
  SettlementDetail,
  SettlementMonth,
  SettlementStatus
} from './income.types'

const STATUSES: readonly SettlementStatus[] = [
  'init',
  'fail',
  'applying',
  'pay_success',
  'pay_fail',
  'need_modify'
]

const METHODS: readonly InvoiceMethod[] = [
  'individual_withhold',
  'individual_owned',
  'company_owned'
]

function readStatus(value: unknown): SettlementStatus {
  const text = readString(value)
  return STATUSES.find((s) => s === text) ?? 'other'
}

function readMethod(value: unknown): InvoiceMethod {
  const text = readString(value)
  return METHODS.find((m) => m === text) ?? ''
}

function toDeductions(value: unknown, amountField: string): SettlementDeduction[] {
  return asArray(value).map((raw) => {
    const r = asRecord(raw)
    return { itemId: readString(r['item_id']), amount: readAmount(r[amountField]) }
  })
}

function toAmounts(r: Raw) {
  return {
    income: readAmount(r['income']),
    availableIncome: readAmount(r['available_income']),
    totalDiamond: readAmount(r['total_diamond']),
    incentiveIncome: readAmount(r['incentive_income']),
    penaltyPaid: readAmount(r['pay_punish_fee']),
    penaltyTotal: readAmount(r['total_punish_fee']),
    playPlanIncome: readAmount(r['play_plan_income']),
    usageCost: readAmount(r['total_usage_price']),
    tax: readAmount(r['tax']),
    developerShare: readAmount(r['developer_share']),
    exchangeRate: readAmount(r['exchange_rate'])
  }
}

/** getIncomes 的一行（某月某平台）。 */
function toSettlementCell(raw: unknown): SettlementCell {
  const r = asRecord(raw)
  return {
    ...toAmounts(r),
    id: readString(r['_id']),
    appliedAt: readString(r['apply_time']),
    availableDetail: asArray(r['available_detail']).map((d) => {
      const m = asRecord(d)
      return { month: readString(m['data_month']), income: readAmount(m['income']) }
    }),
    refunds: toDeductions(r['refund_detail'], 'refund_diamond'),
    penalties: toDeductions(r['punish_detail'], 'punish_money'),
    status: readStatus(r['status']),
    failReason: readString(r['fail_reason']),
    expressId: readString(r['express_id']),
    settleStep: readNumber(r['settle_status']),
    invoiceMethod: readMethod(r['type'])
  }
}

/** data.incomes 为每月每平台一行，按月份合并；platform 不是 pe 的都算电脑端，与网页端一致。 */
export function toSettlementPage(data: unknown): Page<SettlementMonth> {
  const d = asRecord(data)
  const months = new Map<string, { pe: SettlementCell | null; pc: SettlementCell | null }>()
  for (const raw of asArray(d['incomes'])) {
    const r = asRecord(raw)
    const month = readString(r['data_month'])
    const entry = months.get(month) ?? { pe: null, pc: null }
    entry[readString(r['platform']) === 'pe' ? 'pe' : 'pc'] = toSettlementCell(r)
    months.set(month, entry)
  }
  return {
    items: [...months].map(([month, cells]) => ({ month, ...cells })),
    total: readNumber(d['count'])
  }
}

export function toSettlementDetail(data: unknown): SettlementDetail {
  const r = asRecord(data)
  return {
    totalDiamond: readAmount(r['total_diamond']),
    income: readAmount(r['income']),
    incentiveIncome: readAmount(r['incentive_income']),
    tax: readAmount(r['tax']),
    taxIncome: readAmount(r['tax_income']),
    invoiceMethod: readMethod(r['type']),
    developerShare: readAmount(r['developer_share']),
    exchangeRate: readAmount(r['exchange_rate']),
    availableIncome: readAmount(r['available_income']),
    techServiceFee: readAmount(r['tech_service_fee']),
    adjustMoney: readAmount(r['adjust_money']),
    correctTaxIncome: readAmount(r['correct_tax_income']),
    failReason: readString(r['fail_reason'])
  }
}
