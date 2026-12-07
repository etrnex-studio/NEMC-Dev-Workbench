/** 详情页的行（components.md §4.6）：按条件筛出要显示的行，值已格式化为文本。 */
import type {
  ListingDetailView,
  ListingDiscount,
  ListingPriceType
} from '../../../../../shared/dto/listing'
import { formatDate, formatDateTimeSec } from '../../../lib/date-format'

export interface DetailRow {
  readonly key: string
  readonly value: string
  /** 多段值（标签、文件列表）逐项显示。 */
  readonly items?: readonly string[]
  readonly image?: string
}

type T = (key: string, values?: Record<string, unknown>) => string

const PAID: readonly ListingPriceType[] = ['diamond', 'point', 'customDiamond']

const dotDate = (ms: number | null): string => formatDate(ms, '.')

const yesNo = (t: T, value: boolean): string =>
  t(value ? 'listing.detail.yes' : 'listing.detail.no')
const row = (key: string, value: string, extra: Partial<DetailRow> = {}): DetailRow => ({
  key,
  value,
  ...extra
})

/** 试用时长：秒 → “天/小时/分/秒”，只保留非零的部分。 */
function formatDuration(t: T, seconds: number): string {
  const parts: [string, number][] = [
    ['day', Math.floor(seconds / 86_400)],
    ['hour', Math.floor((seconds % 86_400) / 3600)],
    ['minute', Math.floor((seconds % 3600) / 60)],
    ['second', seconds % 60]
  ]
  return parts
    .filter(([, n]) => n > 0)
    .map(([unit, n]) => t(`listing.detail.duration.${unit}`, { n }))
    .join('/')
}

function unitOf(t: T, type: ListingPriceType): string {
  return t(`listing.detail.priceTypes.${type === 'point' ? 'point' : 'diamond'}`)
}

function discountLabel(t: T, d: ListingDetailView, item: ListingDiscount): string {
  const label = t('listing.detail.discountLabel', {
    begin: dotDate(item.beginAt),
    end: dotDate(item.endAt),
    discount: item.discount,
    price: Math.round((d.price.price * item.discount) / 100),
    unit: unitOf(t, d.price.priceType)
  })
  return d.account.official
    ? `${label} ${t('listing.detail.vipDiscount', { discount: item.vipDiscount })}`
    : label
}

function priceText(t: T, d: ListingDetailView): string {
  const p = d.price
  const plain = (price: number) => `${t(`listing.detail.priceTypes.${p.priceType}`)} ${price}`
  const channel = d.account.channelPrice && p.channelPrice > 0
  const base = channel
    ? `${t('listing.detail.priceOfficial', { value: plain(p.price) })} ${t('listing.detail.priceChannel', { value: plain(p.channelPrice) })}`
    : plain(p.price)
  return d.adCount > 0 ? `${base} ${t('listing.detail.adCount', { n: d.adCount })}` : base
}

function headRows(t: T, d: ListingDetailView): DetailRow[] {
  const official = d.account.official
  return [
    row('name', d.name),
    row('id', d.id),
    ...(d.normalNumber ? [row('normalNumber', d.normalNumber)] : []),
    ...(d.vanityNumber ? [row('vanityNumber', d.vanityNumber)] : []),
    ...(official ? [row('mainCity', yesNo(t, d.mainCity))] : []),
    row('domainServer', yesNo(t, d.domainServer)),
    ...(official ? [row('innerSchedule', formatDateTimeSec(d.innerScheduledAt))] : [])
  ]
}

function membershipRows(t: T, d: ListingDetailView): DetailRow[] {
  const official = d.account.official
  return [
    ...(d.collectionName ? [row('collection', d.collectionName)] : []),
    ...(official && d.type !== 7 ? [row('vipOnly', yesNo(t, d.vipOnly))] : []),
    ...(d.account.canSetOfficialItem ? [row('officialItem', yesNo(t, d.officialItem))] : []),
    ...(official ? [row('seasonMod', yesNo(t, d.seasonMod))] : []),
    row('playPlan', yesNo(t, d.playPlan)),
    ...(d.playPlan && d.playPlanMonths >= 0
      ? [row('playPlanTerm', t(`listing.dialogs.playPlan.monthOptions.m${d.playPlanMonths}`))]
      : []),
    row('original', yesNo(t, d.original)),
    ...(!d.original && d.proofImageUrl ? [row('proof', '', { image: d.proofImageUrl })] : [])
  ]
}

function contentRows(t: T, d: ListingDetailView): DetailRow[] {
  const joint = d.jointActivity
  const dyeing = d.dyeingRelation.map((r) => t('listing.detail.dyeingItem', r)).join('、')
  return [
    ...(d.dyeingOrigin ? [row('dyeing', dyeing)] : []),
    row('synced', yesNo(t, d.relatedItemId !== '')),
    ...(joint
      ? [
          row('joint', yesNo(t, true)),
          row('jointContent', joint.show),
          row('jointType', joint.tags.join(';'))
        ]
      : []),
    row('tags', d.tags.join('，')),
    ...(d.prerequisites.length ? [row('prerequisites', d.prerequisites.join('，'))] : []),
    row('version', d.version)
  ]
}

function priceRows(t: T, d: ListingDetailView): DetailRow[] {
  const diamond = d.price.priceType === 'diamond'
  const rankShown = diamond && (d.priceRankSwitch || d.account.usePriceRank) && d.rank
  const paid = PAID.includes(d.price.priceType)
  return [
    row('price', priceText(t, d)),
    ...(rankShown && d.rank
      ? [
          row(
            'rank',
            t('listing.dialogs.price.rankOption', { n: d.rank.index, price: d.rank.price })
          )
        ]
      : []),
    ...(paid && d.discounts.length
      ? [row('discount', '', { items: d.discounts.map((x) => discountLabel(t, d, x)) })]
      : []),
    row('activity', d.activityDesc)
  ]
}

export function basicRows(t: T, d: ListingDetailView): DetailRow[] {
  const head = headRows(t, d)
  if (d.mainCity) return head
  return [...head, ...membershipRows(t, d), ...contentRows(t, d), ...priceRows(t, d)]
}

const fileLines = (t: T, files: ListingDetailView['files']): string[] =>
  files.map(
    (f) =>
      `${t('listing.detail.fileName', { name: f.name })}  ${t('listing.detail.addVersion', { value: yesNo(t, f.addVersion) })}`
  )

export function resourceRows(t: T, d: ListingDetailView): DetailRow[] {
  const n = d.names
  const lobby = d.type === 6
  return [
    row('type', [n.type, n.subType, n.secondType].filter(Boolean).join(' ')),
    ...(d.type === 2 && n.labels.length ? [row('labels', n.labels.join('、'))] : []),
    ...(d.dyeing ? [row('dyeingColor', d.dyeing)] : []),
    ...(d.rarity ? [row('rarity', n.rarity)] : []),
    ...(lobby
      ? [
          row('antiCheat', yesNo(t, d.antiCheat)),
          row('achievement', yesNo(t, d.achievement)),
          row('lobbyTags', n.lobbyTags.join('、'))
        ]
      : []),
    ...(d.trialDuration > 0 ? [row('trial', formatDuration(t, d.trialDuration))] : []),
    ...(d.modVersion ? [row('modApi', d.modVersion)] : []),
    ...(d.bodyType ? [row('bodyType', n.bodyType || d.bodyType)] : []),
    row('files', '', { items: fileLines(t, d.files) })
  ]
}

export function demoRows(t: T, d: ListingDetailView, typeName: string): DetailRow[] {
  const demo = d.demo
  if (!demo) return []
  return [
    row('demoName', demo.name),
    row('type', typeName),
    row('trial', formatDuration(t, demo.trialDuration) || '-'),
    row('demoDeadline', formatDateTimeSec(demo.trialDeadline)),
    row('files', '', { items: fileLines(t, demo.files) })
  ]
}
