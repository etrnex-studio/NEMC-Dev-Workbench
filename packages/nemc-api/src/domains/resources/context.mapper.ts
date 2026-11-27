import { asArray, asRecord, readFlag, readNumber, readString, type Raw } from '../../mapping/read'
import type {
  ResourceCode,
  ResourceImageSlot,
  PersonaTypeGroup,
  ResourcePriceType,
  ResourceStatus,
  ResourcesConsts,
  ResourcesSettings,
  ResourcesUser
} from './common.types'

const STATUSES: ReadonlySet<string> = new Set([
  'online',
  'accept',
  'reject',
  'reviewing',
  'preparing',
  'init',
  'self_test',
  'self_test_prepare',
  'online_preparing',
  'appoint_online',
  'submitted'
])

export function readStatus(value: unknown): ResourceStatus {
  const status = readString(value)
  return STATUSES.has(status) ? (status as ResourceStatus) : 'unknown'
}

/** 网页端直接 new Date(值)：数字按毫秒，字符串按本地时间解析；无法解析时为 null。 */
export function readTime(value: unknown): number | null {
  if (value === null || value === undefined || value === '' || value === 0) return null
  const ms = typeof value === 'number' ? value : new Date(readString(value)).getTime()
  return Number.isFinite(ms) ? ms : null
}

const pad = (n: number): string => String(n).padStart(2, '0')

/** 定时上架时间按网页端格式发出：本地时间 YYYY-MM-DD HH:mm:00。 */
export function platformTime(ms: number): string {
  const d = new Date(ms)
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  return `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`
}

/** 多选参数按 axios 默认写法拼进路径：key[]=a&key[]=b。 */
export function withArrayQuery(path: string, key: string, values: readonly string[]): string {
  if (values.length === 0) return path
  const name = encodeURIComponent(`${key}[]`)
  return `${path}?${values.map((v) => `${name}=${encodeURIComponent(v)}`).join('&')}`
}

const codeTitles = (value: unknown): ResourceCode[] =>
  asArray(value).map((v) => {
    const r = asRecord(v)
    return { id: readNumber(r['id']), title: readString(r['title']) }
  })

// price_type 可能是数组，也可能是以类型为键的对象
function priceTypes(value: unknown): ResourcePriceType[] {
  const entries = Array.isArray(value)
    ? value.map((v) => [readString(asRecord(v)['id']), v] as const)
    : Object.entries(asRecord(value))
  return entries.map(([key, v]) => {
    const r = asRecord(v)
    return {
      id: readString(r['id'], key),
      title: readString(r['title']),
      min: readNumber(r['min']),
      max: readNumber(r['max'], 99_999),
      step: readNumber(r['step'], 1) || 1
    }
  })
}

const imageSlot = (r: Raw): ResourceImageSlot => ({
  id: readNumber(r['id']),
  title: readString(r['title']),
  width: readNumber(r['width']),
  height: readNumber(r['height']),
  required: readFlag(r['required']),
  version: readString(r['version'])
})

function personaTypes(consts: Raw): PersonaTypeGroup[] {
  const subs = asRecord(asRecord(consts['sub_persona_type'])['pe'])
  return codeTitles(asRecord(consts['pri_persona_type'])['pe']).map((group) => ({
    ...group,
    subTypes: codeTitles(subs[String(group.id)])
  }))
}

function personaChannelIds(consts: Raw): number[] | null {
  const ids = asRecord(asRecord(consts['special_channel'])['pe'])['21']
  return Array.isArray(ids) ? ids.map((id) => readNumber(id)) : null
}

export function toResourcesConsts(data: unknown): ResourcesConsts {
  const c = asRecord(data)
  return {
    peTypes: codeTitles(asRecord(c['pri_type'])['pe']),
    priceTypes: priceTypes(c['price_type']),
    peChannels: asArray(asRecord(c['channel'])['pe'])
      .map((v) => imageSlot(asRecord(v)))
      .filter((slot) => slot.id !== 7),
    personaChannelIds: personaChannelIds(c),
    chargeTypes: asArray(asRecord(c['charge_type'])['pc']).map((v) =>
      typeof v === 'object' ? readString(asRecord(v)['id']) : readString(v)
    ),
    rarities: asArray(c['item_rarities']).map((v) => {
      const r = asRecord(v)
      return { id: readNumber(r['rarity']), title: readString(r['title']) }
    }),
    personaTypes: personaTypes(c)
  }
}

/** 只读取下列字段；实名、开发者 ID、银行卡等人身信息一律不读。 */
export function toResourcesUser(data: unknown): ResourcesUser {
  const me = asRecord(data)
  return {
    nickname: readString(me['nickname']),
    official: readFlag(me['official']),
    exemptWeakOfflineRemain: readNumber(me['exempt_review_weak_offline_remain']),
    remainUrgentCount: readNumber(me['remain_urgent_count']),
    unlimitReviewLimit: readFlag(me['unlimit_review_limit']),
    canSetConflictNotify: readFlag(me['can_set_conflict_notify'])
  }
}

/** 需要的运营配置名；读取失败的配置按空处理。 */
export const SETTING_NAMES = [
  'collection_setting',
  'resource_option_text',
  'item_price_setting',
  'resource_common_tips',
  'resource_upload_instruction',
  'async_wait_queue_setting',
  'emerald_close_setting'
] as const

type SettingName = (typeof SETTING_NAMES)[number]

export function toResourcesSettings(
  settings: Readonly<Record<SettingName, Raw>>
): ResourcesSettings {
  const collection = settings.collection_setting
  const option = settings.resource_option_text
  const price = settings.item_price_setting
  const tips = settings.resource_common_tips
  const link = readString(collection['combo_instruction_link'])
  return {
    comboIntroHtml: readString(collection['combo_instruction_desc']).replace(
      /\{\{combo_instruction_link\}\}/g,
      link
    ),
    selfTestEnabled: readString(collection['self_test_switch']) !== '0',
    comboMinPrice: readNumber(price['resource_combine_pack_min_diamond']),
    comboDiscountTipHtml: readString(price['combine_discount_instruction']),
    comboPackTypeTipHtml: readString(price['combine_pack_type_instruction']),
    newPriceRankSwitch: readFlag(price['new_price_rank_switch']),
    urgentTipHtml: readString(option['resource_urgent']),
    updateSummaryTipHtml: readString(option['update_summary']),
    editImageTipHtml: readString(tips['editImg_tip']),
    uploadVideoTipHtml: readString(tips['uploadVideo_tip']),
    weakOfflineTipHtml: readString(tips['weak_offline_tip']),
    videoDescHtml: readString(settings.resource_upload_instruction['vedio_desc']),
    queueTooLongHtml: readString(settings.async_wait_queue_setting['queue_too_long_notify']),
    emeraldClosed: readString(settings.emerald_close_setting['enabled']) === '1'
  }
}
