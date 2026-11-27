import type { ResourceCode } from '../../../../../../../shared/dto/resources'

type Translate = (key: string, params?: Record<string, unknown>) => string

const KNOWN_TYPES = new Set([1, 2, 3, 4, 5, 6, 7])

/** 资源类别名称：优先用平台常量，没有时用网页端筛选项的固定名称。 */
export function typeTitle(typeId: number, peTypes: readonly ResourceCode[], t: Translate): string {
  const title = peTypes.find((p) => p.id === typeId)?.title
  if (title) return title
  return KNOWN_TYPES.has(typeId) ? t(`resources.types.t${typeId}`) : String(typeId)
}

/** 价格：钻石显示“N 钻石”，绿宝石显示“N 绿宝石”，其余原样。 */
export function priceLabel(price: number, priceType: string, t: Translate): string {
  if (priceType === 'diamond') return t('resources.price.diamond', { n: price })
  if (priceType === 'point') return t('resources.price.point', { n: price })
  return String(price)
}
