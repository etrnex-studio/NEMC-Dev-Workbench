import type { EditorEnv, EditorForm } from './form'
import type { Option } from './options'
import { PAID_TYPES, rankMode } from './visibility'

/** 切换定价类型时 price_rank 的特殊值（docs/internal/platform/features/components.md §3.2）。 */
const RANK_OF: Readonly<Record<string, number>> = {
  unrestricted_diamond: -3,
  free: -4,
  point: -5,
  nosale: -6
}
const RANK_UNSET = -100
const DOMAIN_PRICE_TYPES = ['diamond', 'nosale']

export const defaultPriceRank = (priceType: string): number => RANK_OF[priceType] ?? RANK_UNSET

export interface PriceLabels {
  readonly unrestricted: string
  readonly point: string
}

interface PriceEnv {
  readonly creating: boolean
  readonly originalPoint: boolean
  readonly emeraldLocked: boolean
  readonly locked: boolean
}

function priceEnv(env: EditorEnv): PriceEnv {
  const isNew = env.variant === 'new'
  const originalPoint = isNew && env.item?.priceType === 'point'
  return {
    creating: env.item === null,
    originalPoint,
    emeraldLocked: originalPoint && !env.ctx.emeraldOpen,
    locked: env.item?.discountActivityStatus === 'accept'
  }
}

interface OptionScope {
  readonly form: EditorForm
  readonly env: EditorEnv
  readonly p: PriceEnv
}

function disabled(id: string, { form, env, p }: OptionScope): boolean {
  if (p.locked || p.emeraldLocked || id === 'point') return true
  if (p.originalPoint && id !== 'diamond') return true
  if (id === 'diamond' && !env.ctx.user.cardBound) return true
  if (env.ctx.user.realnamePending && p.creating && id !== 'free') return true
  return form.domainServer && !DOMAIN_PRICE_TYPES.includes(id)
}

/** 定价类型选项与禁用规则；承接礼包始终滤掉，存量绿宝石组件插入禁用的“绿宝石”。 */
export function priceTypeOptions(
  form: EditorForm,
  env: EditorEnv,
  labels: PriceLabels
): Option<string>[] {
  const p = priceEnv(env)
  const base = env.ctx.consts.priceTypes
    .filter((o) => o.id !== 'gift')
    .map((o) => ({ value: o.id, label: o.title }))
  const extra = [
    ...(env.ctx.user.official
      ? [{ value: 'unrestricted_diamond', label: labels.unrestricted }]
      : []),
    ...(p.originalPoint && !base.some((o) => o.value === 'point')
      ? [{ value: 'point', label: labels.point }]
      : [])
  ]
  return [...base, ...extra].map((o) => ({ ...o, disabled: disabled(o.value, { form, env, p }) }))
}

export const isPaid = (type: string): boolean => PAID_TYPES.includes(type)

/** 切换类型：重置档位、价格与折扣；价格为付费时 10，否则 0。 */
export function switchPriceType(form: EditorForm, type: string): void {
  form.priceType = type
  form.priceRank = defaultPriceRank(type)
  form.channelPriceRank = form.priceRank
  form.price = isPaid(type) ? 10 : 0
  form.channelPrice = form.price
  form.discounts = []
  if (type !== 'diamond') {
    form.playPlan = false
    form.playPlanMonths = null
  }
}

/** 价格取整到 10 的倍数，付费不低于 10。 */
export function roundPrice(value: number | null, type: string): number {
  const min = isPaid(type) ? 10 : 0
  return Math.max(min, Math.round((value ?? min) / 10) * 10)
}

/** 档位模式下钻石价格只读，由所选档位回填。 */
export const priceReadOnly = (form: EditorForm, env: EditorEnv): boolean =>
  rankMode(env) && form.priceType === 'diamond'

/** 渠道价：账号开通渠道且为钻石或自定义钻石。 */
export const hasChannelPrice = (form: EditorForm, env: EditorEnv): boolean =>
  env.variant === 'new' &&
  env.ctx.user.canOfficeChannel &&
  (form.priceType === 'diamond' || form.priceType === 'unrestricted_diamond')

/** 折后价：parseInt(价格 × 折扣 / 100)。 */
export const discounted = (price: number, discount: number): number =>
  Math.floor((price * discount) / 100)
