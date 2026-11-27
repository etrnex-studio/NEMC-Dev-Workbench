/** 收益结算的按钮条件与提示内容，与网页端一致（docs/internal/platform/features/data-income.md §5.4）。 */
import type { SettlementAccount, SettlementCell } from '../../../../../shared/dto/income'
import { exchangeRateText, formatMonth, formatYuan } from '../format'

/** 最低结算额（元）；白名单账号不受限制。 */
const MIN_SETTLE_INCOME = 1000

export type MainAction = 'start' | 'retry' | 'reapply' | 'express'

/** 一行提示：文本键与参数，由界面翻译。 */
export interface TipLine {
  readonly key: string
  readonly params?: Readonly<Record<string, string | number>>
}

const WITHHOLD = 'individual_withhold'
const TIPS = 'income.settle.tips'

/** 代扣代缴且第 4 步打款失败：重新申请结算。 */
const isReapply = (c: SettlementCell): boolean => c.settleStep === 5 && c.invoiceMethod === WITHHOLD

/** 主按钮文字。 */
export function mainActionOf(c: SettlementCell): MainAction | null {
  if (isReapply(c)) return 'reapply'
  if (c.status === 'init') return 'start'
  if (c.status === 'fail') return 'retry'
  return c.status === 'applying' && !c.expressId ? 'express' : null
}

/** 主按钮显示条件：状态与发票方式满足，并且可结算金额不少于 1000 元或在白名单。 */
export function showsMainAction(c: SettlementCell, account: SettlementAccount): boolean {
  const waitingExpress =
    c.status === 'applying' && c.invoiceMethod !== WITHHOLD && c.expressId === ''
  const eligible = c.status === 'init' || c.status === 'fail' || waitingExpress || isReapply(c)
  return eligible && ((c.availableIncome ?? Number.NaN) >= MIN_SETTLE_INCOME || account.whitelisted)
}

/** 开始结算时要上传电子发票（代扣代缴不需要）。 */
export const needsInvoice = (c: SettlementCell): boolean =>
  c.invoiceMethod !== WITHHOLD && c.status === 'init'

/** 白名单账号且可结算金额不大于 0 时，整格显示“限时开放提现入口”。 */
export const showsWhitelistEntry = (c: SettlementCell, account: SettlementAccount): boolean =>
  account.whitelisted && !((c.availableIncome ?? 0) > 0)

const yuan = (n: number | null): string => formatYuan(n ?? 0)

export function monthIncomeTip(c: SettlementCell): TipLine[] {
  return [
    { key: `${TIPS}.developerShare`, params: { n: yuan(c.developerShare) } },
    { key: `${TIPS}.allowance`, params: { n: yuan(c.incentiveIncome) } },
    { key: `${TIPS}.tax`, params: { n: yuan(c.tax) } },
    { key: `${TIPS}.rate`, params: { r: exchangeRateText(c.exchangeRate) } },
    { key: `${TIPS}.cash`, params: { n: yuan(c.availableIncome) } }
  ]
}

/** 不足 1000 元时提示无法结算，否则倒序列出各月可结算收益。 */
export function availableTip(c: SettlementCell): TipLine[] {
  if ((c.availableIncome ?? 0) < MIN_SETTLE_INCOME) {
    return [{ key: `${TIPS}.notEnough`, params: { min: MIN_SETTLE_INCOME } }]
  }
  return [...c.availableDetail].reverse().map((d) => ({
    key: `${TIPS}.monthLine`,
    params: { month: formatMonth(d.month), n: yuan(d.income) }
  }))
}

export function refundTip(c: SettlementCell): TipLine[] {
  return [...c.refunds].reverse().map((r) => ({
    key: `${TIPS}.refund`,
    params: { id: r.itemId, n: yuan(r.amount) }
  }))
}

/** 应扣、实扣、待扣（差值大于 0 时）与扣费明细。 */
export function penaltyTip(c: SettlementCell): TipLine[] {
  const total = c.penaltyTotal ?? 0
  const paid = c.penaltyPaid ?? 0
  const lines: TipLine[] = []
  if (total) lines.push({ key: `${TIPS}.penaltyTotal`, params: { n: yuan(total) } })
  if (paid) lines.push({ key: `${TIPS}.penaltyPaid`, params: { n: yuan(paid) } })
  if (total - paid > 0) lines.push({ key: `${TIPS}.penaltyDue`, params: { n: yuan(total - paid) } })
  if (c.penalties.length === 0) return lines
  lines.push({ key: `${TIPS}.penaltyDetail` })
  for (const p of [...c.penalties].reverse()) {
    lines.push({ key: `${TIPS}.penaltyLine`, params: { id: p.itemId, n: yuan(p.amount) } })
  }
  return lines
}

export type StepState = 'finish' | 'process' | 'wait' | 'error'

/** 结算进度：0–4 为已完成步数；5、6 表示第 4 步失败（打款失败、审核未通过）。 */
export function settlementSteps(step: number): {
  current: number
  status: StepState
  failed: '' | 'payFail' | 'reviewFail'
} {
  if (step >= 5)
    return { current: 4, status: 'error', failed: step === 6 ? 'reviewFail' : 'payFail' }
  const done = Math.max(0, Math.floor(step))
  return done >= 4
    ? { current: 4, status: 'finish', failed: '' }
    : { current: done + 1, status: 'process', failed: '' }
}

/** 失败原因显示在进度下方：进度停在第 3 步或第 4 步失败时。 */
export const showsFailReasonBelow = (step: number, reason: string): boolean =>
  reason !== '' && (step === 3 || step >= 5)
