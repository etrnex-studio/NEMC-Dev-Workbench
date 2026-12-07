import {
  asArray,
  asRecord,
  readFlag,
  readNumber,
  readSeconds,
  readString,
  type Raw
} from '../../mapping/read'
import type {
  BodyTypeId,
  BodyTypeOption,
  ChannelSlot,
  EditorConsts,
  EditorSettings,
  EditorUser,
  ImageSize,
  JointActivity,
  NamedOption,
  PriceRank,
  SubTypeConfig
} from './editor.types'

/** 只读取编辑页需要的开关；card_no 只换算为是否绑卡，不保留原值。 */
export function toEditorUser(data: unknown): EditorUser {
  const me = asRecord(data)
  const cooldown = readSeconds(me['ea_item_cd_timestamp'])
  return {
    canSyncPc: readFlag(me['can_sync_pc']),
    official: readFlag(me['official']),
    isOfficial: readFlag(me['is_official']),
    cardBound: readString(me['card_no']).trim() !== '',
    realnamePending: readFlag(me['is_unirealname']) && readString(me['review']) !== 'passed',
    prerequisiteSwitch: readFlag(me['prerequisite_switch']),
    skinForbidden: readFlag(me['skin_item_forbidden']),
    eaEnabled: readNumber(me['ea_item_enable']) === 1,
    eaCooldownDays: readNumber(me['ea_item_cd_days']),
    eaCooldownUntil: cooldown && cooldown > 0 ? cooldown : null,
    tagLimited: readFlag(me['pe_item_tag_limit']),
    canSetOfficialItem: readFlag(me['can_set_official_item']),
    canOfficeChannel: readFlag(me['can_office_channel']),
    usePriceRank: readFlag(me['use_price_rank']),
    canSetConflictNotify: readFlag(me['can_set_conflict_notify']),
    canSetDlc: readFlag(me['can_set_dlc']),
    unlimitReviewLimit: readFlag(me['unlimit_review_limit']),
    canSetAiCommands: readFlag(me['can_set_ai_commands']),
    individual: readString(me['type']) === 'other_individual'
  }
}

const toOption = (value: unknown): NamedOption => {
  const o = asRecord(value)
  return { id: readNumber(o['id']), title: readString(o['title']) }
}

const options = (value: unknown): NamedOption[] => asArray(value).map(toOption)

/** 与网页端一致：fp_type 键存在且为假值时不显示资源包；字符串为通道类型，其余按缺省处理。 */
function toFpType(o: Raw): string | false | null {
  const fp = o['fp_type']
  if ('fp_type' in o && !fp) return false
  return typeof fp === 'string' ? fp : null
}

/** file_type 是以 | 分隔的扩展名列表：拆开后小写、去掉前导点，没有有效项时为 zip。 */
function toFileTypes(raw: string): string[] {
  const list = raw
    .split('|')
    .map((s) => s.trim().toLowerCase().replace(/^\.+/, ''))
    .filter(Boolean)
  return list.length ? [...new Set(list)] : ['zip']
}

// 网页端宽、高都有值时才检查这一项
function toImageSize(value: unknown): ImageSize | null {
  const o = asRecord(value)
  const size = { width: readNumber(o['width']), height: readNumber(o['height']) }
  return size.width > 0 && size.height > 0 ? size : null
}

function packFields(o: Raw) {
  const fileType = readString(o['file_type']).trim() || 'zip'
  return {
    fpType: toFpType(o),
    fileType,
    fileTypes: toFileTypes(fileType),
    eqSize: asArray(o['eqsize'])
      .map(toImageSize)
      .filter((s): s is ImageSize => s !== null),
    ltSize: toImageSize(o['ltsize']),
    gtSize: toImageSize(o['gtsize'])
  }
}

const toBodyTypeId = (value: unknown): BodyTypeId | '' =>
  typeof value === 'number' && Number.isFinite(value)
    ? value
    : typeof value === 'string'
      ? value
      : ''

function toBodyTypes(value: unknown): BodyTypeOption[] {
  return asArray(value).flatMap((item) => {
    const o = asRecord(item)
    const id = toBodyTypeId(o['id'])
    return id === '' ? [] : [{ id, title: readString(o['title']) }]
  })
}

function toSubType(value: unknown): SubTypeConfig {
  const o = asRecord(value)
  return {
    ...toOption(o),
    vipOnly: readFlag(o['vip_only']),
    modVersion: readFlag(o['mod_version']),
    video: o['video'] === undefined || o['video'] === null ? null : readFlag(o['video']),
    isEffect: readFlag(o['is_effect']),
    ...packFields(o),
    bodyTypes: toBodyTypes(o['body_type']),
    lobby: readFlag(o['lobby'])
  }
}

// 网页端按这个标题判断槽位尚未启用
const NOT_ENABLED_TITLE = '迭代ICON'

function toChannel(value: unknown): ChannelSlot {
  const o = asRecord(value)
  const option = toOption(o)
  return {
    ...option,
    width: readNumber(o['width']),
    height: readNumber(o['height']),
    required: readNumber(o['required']) === 1,
    version: readNumber(o['version']),
    notEnabled: option.title === NOT_ENABLED_TITLE
  }
}

const mapValues = <T>(value: unknown, fn: (v: unknown) => T): Record<string, T> =>
  Object.fromEntries(Object.entries(asRecord(value)).map(([k, v]) => [k, fn(v)]))

/** mc_consts 中手机版用到的部分；缺失的分组按空列表处理。 */
export function toEditorConsts(data: unknown): EditorConsts {
  const c = asRecord(data)
  const pe = (key: string): unknown => asRecord(c[key])['pe']
  const labels = asRecord(c['label_type'])
  return {
    priTypes: options(pe('pri_type')),
    subTypes: mapValues(pe('sub_type'), (v) => asArray(v).map(toSubType)),
    modSecondTypes: options(asRecord(c['mod_second_type'])['2']),
    realmsOnlyTypes: options(asRecord(c['realms_only_play_type'])['2']),
    playLabels: options(labels['1']),
    themeLabels: options(labels['2']),
    channels: asArray(pe('channel')).map(toChannel),
    specialChannels: mapValues(pe('special_channel'), (v) =>
      asArray(v).map((id) => readNumber(id))
    ),
    priceTypes: asArray(c['price_type']).map((v) => {
      const o = asRecord(v)
      return { id: readString(o['id']), title: readString(o['title']) }
    }),
    rarities: asArray(c['item_rarities']).map((v) => {
      const o = asRecord(v)
      return { id: readNumber(o['rarity']), title: readString(o['title']) }
    }),
    modVersions: asArray(c['mod_version']).map((v) => readString(v)),
    priEffects: options(pe('pri_effect_type')),
    subEffects: mapValues(pe('sub_effect_type'), options),
    chargeTypes: asArray(pe('charge_type')).map((v) => readString(v)),
    lobbyTags: options(c['lobby_tags']),
    itemTagLimit: readNumber(c['item_tag_limit']) || 2
  }
}

/** 运营配置里有几项是 JSON 字符串；解析失败按空对象处理。 */
function parseJson(value: unknown): unknown {
  if (typeof value !== 'string' || !value.trim()) return value
  try {
    return JSON.parse(value) as unknown
  } catch {
    return null
  }
}

function toPriceRanks(value: unknown): PriceRank[] {
  return asArray(parseJson(value)).map((v) => {
    const o = asRecord(v)
    return {
      price: readNumber(o['price']),
      canDiscount: readString(o['can_use_discount'], '1') !== '0',
      minDiscount: readNumber(o['min_discount'])
    }
  })
}

/** 编辑页读取的运营配置，键为配置名。 */
export const EDITOR_SETTING_NAMES = [
  'async_wait_queue_setting',
  'resource_option_text',
  'resource_common_tips',
  'resource_upload_instruction',
  'item_price_setting',
  'emerald_close_setting',
  'collection_setting',
  'mod_version_notification'
] as const

export type EditorSettingName = (typeof EDITOR_SETTING_NAMES)[number]

function modApi(options: Raw, tips: Raw) {
  const tip = asRecord(parseJson(tips['modAPI_tip']))
  return {
    modApiOptions: Object.entries(asRecord(parseJson(options['modAPI_options']))).map(
      ([version, label]) => ({ version, label: readString(label, version) })
    ),
    modApiTip: {
      desc1: readString(tip['desc1']),
      link: readString(tip['link']),
      desc2: [readString(tip['desc2']), readString(tip['desc3'])].filter(Boolean).join('\n')
    }
  }
}

function modVersion(s: Raw) {
  const at = (key: string) => {
    const ms = readSeconds(s[key])
    return ms && ms > 0 ? ms : null
  }
  return {
    modVersionDefault: readString(s['default_version']),
    modVersionRelease: readString(s['release_version']),
    modVersionReleaseAt: at('release_timestamp'),
    modVersionSubmitAllowAt: at('submit_allow_timestamp'),
    modVersionNotification: readString(s['notification'])
  }
}

export function toEditorSettings(
  settings: Readonly<Record<EditorSettingName, Raw>>
): EditorSettings {
  const text = settings.resource_option_text
  const tips = settings.resource_common_tips
  const upload = settings.resource_upload_instruction
  const price = settings.item_price_setting
  return {
    queueTooLongNotify: readString(settings.async_wait_queue_setting['queue_too_long_notify']),
    originalWorksHtml: readString(text['original_works']),
    updateSummaryHtml: readString(text['update_summary']),
    lobbyDescHtml: readString(text['resource_lobby_desc']),
    ...modApi(text, tips),
    editImgTip: readString(tips['editImg_tip']),
    bannerPicTip: readString(tips['banner_pic_tip']),
    uploadVideoTip: readString(tips['uploadVideo_tip']),
    mountCallTip: readString(tips['mount_call_tip']),
    uploadInstructionHtml: readString(upload['instruction']),
    bannerInstructionHtml: readString(upload['resource_center_banner_instruction']),
    videoDescHtml: readString(upload['vedio_desc']),
    priceRankSwitch: readString(price['new_price_rank_switch']) === '1',
    priceRanks: toPriceRanks(price['item_price_rank']),
    priceTopInstructionHtml: readString(price['price_top_instruction']),
    priceTopPointInstructionHtml: readString(price['price_top_point_instruction']),
    priceDiscountInstructionHtml: readString(price['price_discount_instruction']),
    emeraldOpen: readString(settings.emerald_close_setting['enabled']) === '1',
    collectionSwitch: readString(settings.collection_setting['data_manipulate_switch']) === '1',
    ...modVersion(settings.mod_version_notification)
  }
}

export function toJointActivities(data: unknown): JointActivity[] {
  return asArray(asRecord(data)['data']).map((v) => {
    const o = asRecord(v)
    return {
      name: readString(o['name']),
      show: readString(o['show']),
      instructionHtml: readString(o['instruction']),
      tags: Object.entries(asRecord(o['tag'])).map(([value, label]) => ({
        value,
        label: readString(label)
      }))
    }
  })
}

export const toTagLibrary = (data: unknown): string[] =>
  asArray(asRecord(data)['tag_list'])
    .map((v) => readString(v))
    .filter(Boolean)

export function toCollections(data: unknown): NamedOption[] {
  return asArray(asRecord(data)['data']).map((v) => {
    const o = asRecord(v)
    return { id: readNumber(o['id']), title: readString(o['name']) }
  })
}

/** 前置模组搜索结果在 item 中，兜底 list。 */
export function toItemOptions(data: unknown): { id: string; name: string }[] {
  const d = asRecord(data)
  const rows = Array.isArray(d['item']) ? d['item'] : d['list']
  return asArray(rows).map((v) => {
    const o = asRecord(v)
    return { id: readString(o['item_id']), name: readString(o['item_name']) }
  })
}
