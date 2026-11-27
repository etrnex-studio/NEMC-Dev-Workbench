import type {
  ComboDetailView,
  ComboFormInput,
  ComboItem,
  ResourceImageSlot,
  ResourcesContextView
} from '../../../../../../../shared/dto/resources'
import { richEmpty } from '../../../../../components/domain/rich/rich-length'
import {
  DISCOUNT_MAX,
  DISCOUNT_MIN,
  MAX_ITEMS,
  MIN_ITEMS,
  meetsMinPrice,
  overlaps
} from './combo-rules'

/** 资源行；mine 表示本次在工作台中由本人添加（平台返回的行不读取开发者 ID，无法判断归属）。 */
export type FormItem = ComboItem & { readonly mine?: boolean }

export interface TimeDiscount {
  readonly percent: number
  readonly beginAt: number
  readonly endAt: number
}

export interface ComboForm {
  name: string
  baseDiscount: number | null
  timeDiscounts: TimeDiscount[]
  items: FormItem[]
  /** 详情富文本（与网页端相同的编辑器）。 */
  infoHtml: string
  updateSummary: string
  /** 图片槽位编号 → 地址。 */
  images: Record<number, string>
  video: VideoValue
  weakOffline: boolean
  weakOfflineReason: string
}

/** 视频与封面；两者必须成对。 */
export interface VideoValue {
  url: string
  name: string
  size: number
  coverUrl: string
}

export type FormSection = 'basic' | 'items' | 'listing' | 'info' | 'images' | 'video'

export const emptyForm = (): ComboForm => ({
  name: '',
  baseDiscount: null,
  timeDiscounts: [],
  items: [],
  infoHtml: '',
  updateSummary: '',
  images: {},
  video: { url: '', name: '', size: 0, coverUrl: '' },
  weakOffline: false,
  weakOfflineReason: ''
})

export function formFromDetail(d: ComboDetailView): ComboForm {
  return {
    name: d.name,
    baseDiscount: d.defaultDiscount?.percent ?? null,
    timeDiscounts: d.timeLimitDiscounts.map((x) => ({
      percent: x.percent,
      beginAt: x.beginAt ?? 0,
      endAt: x.endAt ?? 0
    })),
    items: [...d.items.filter((i) => i.core), ...d.items.filter((i) => !i.core)],
    infoHtml: d.infoHtml,
    updateSummary: d.updateSummary,
    images: Object.fromEntries(d.images.map((i) => [i.channelId, i.url])),
    video: {
      url: d.video?.url ?? '',
      name: d.video ? (d.video.url.split('/').pop() ?? '') : '',
      size: d.video?.size ?? 0,
      coverUrl: d.video?.coverUrl ?? ''
    },
    weakOffline: d.weakOffline,
    weakOfflineReason: d.weakOfflineReason
  }
}

export const totalPrice = (items: readonly FormItem[]): number =>
  items.reduce((sum, i) => sum + i.price, 0)

/** 上架设置卡片的出现条件：已有 ID、状态为已上架 / 待提交 / 未通过、且上过架。 */
export const showListingCard = (d: ComboDetailView | null): boolean =>
  Boolean(d && ['online', 'init', 'reject'].includes(d.status) && d.onlineAt !== null)

export interface FormProblem {
  readonly section: FormSection
  /** i18n 键与参数。 */
  readonly key: string
  readonly params?: Record<string, number>
}

function basicProblem(f: ComboForm): FormProblem | null {
  if (!f.name.trim()) return { section: 'basic', key: 'resources.combo.basic.nameRequired' }
  if (f.baseDiscount === null) return { section: 'basic', key: 'resources.combo.discount.needBase' }
  return null
}

function itemsProblem(f: ComboForm): FormProblem | null {
  if (f.items.length < MIN_ITEMS || f.items.length > MAX_ITEMS)
    return { section: 'items', key: 'resources.combo.items.count' }
  if (!f.items.some((i) => i.core))
    return { section: 'items', key: 'resources.combo.items.needCore' }
  return null
}

function discountProblem(f: ComboForm, minPrice: number): FormProblem | null {
  const total = totalPrice(f.items)
  const percents = [f.baseDiscount ?? 0, ...f.timeDiscounts.map((d) => d.percent)]
  if (percents.some((p) => p < DISCOUNT_MIN || p > DISCOUNT_MAX))
    return { section: 'basic', key: 'resources.combo.discount.range' }
  if (percents.some((p) => !meetsMinPrice(total, p, minPrice)))
    return { section: 'basic', key: 'resources.combo.discount.minPrice', params: { n: minPrice } }
  if (overlaps(f.timeDiscounts))
    return { section: 'basic', key: 'resources.combo.discount.overlap' }
  return null
}

function mediaProblem(f: ComboForm, slots: readonly ResourceImageSlot[]): FormProblem | null {
  if (slots.some((s) => s.required && !f.images[s.id]))
    return { section: 'images', key: 'resources.combo.images.required' }
  if (f.video.url && !f.video.coverUrl)
    return { section: 'video', key: 'resources.combo.video.needCover' }
  if (!f.video.url && f.video.coverUrl)
    return { section: 'video', key: 'resources.combo.video.needVideo' }
  return null
}

/** 校验顺序：基本信息 → 资源 → 折扣 → 弱下架 → 详情 → 图片 → 视频。 */
export function validateForm(
  f: ComboForm,
  context: ResourcesContextView,
  listingCard: boolean
): FormProblem | null {
  const weak =
    listingCard && f.weakOffline && !f.weakOfflineReason.trim()
      ? { section: 'listing' as const, key: 'resources.combo.listing.reasonRequired' }
      : null
  const info = richEmpty(f.infoHtml)
    ? { section: 'info' as const, key: 'resources.combo.info.required' }
    : null
  return (
    basicProblem(f) ??
    itemsProblem(f) ??
    discountProblem(f, context.comboMinPrice) ??
    weak ??
    info ??
    mediaProblem(f, context.consts.peChannels)
  )
}

// 平台没有返回的槽位里已有的图片也原样保留
function imageInputs(f: ComboForm, slots: readonly ResourceImageSlot[]): ComboFormInput['images'] {
  const known = new Set(slots.map((s) => s.id))
  const fromSlots = slots.flatMap((s) => {
    const url = f.images[s.id]
    return url ? [{ channelId: s.id, url, required: s.required, version: s.version }] : []
  })
  const extra = Object.entries(f.images)
    .filter(([id, url]) => url && !known.has(Number(id)))
    .map(([id, url]) => ({ channelId: Number(id), url, required: false, version: '' }))
  return [...fromSlots, ...extra]
}

export function toFormInput(f: ComboForm, slots: readonly ResourceImageSlot[]): ComboFormInput {
  return {
    name: f.name.trim(),
    defaultDiscount: f.baseDiscount ?? DISCOUNT_MAX,
    timeLimitDiscounts: f.timeDiscounts,
    items: f.items.map((i) => ({ id: i.id, core: i.core })),
    infoHtml: f.infoHtml,
    updateSummary: f.updateSummary,
    images: imageInputs(f, slots),
    video: f.video.url
      ? { url: f.video.url, size: f.video.size, coverUrl: f.video.coverUrl }
      : null,
    // 上架设置卡片不显示时，弱下架字段按详情原样回传
    weakOffline: f.weakOffline,
    weakOfflineReason: f.weakOffline ? f.weakOfflineReason.trim() : ''
  }
}
