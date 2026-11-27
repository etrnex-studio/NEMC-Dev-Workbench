/**
 * 保存请求体的字段表：网页端只发送编辑表单里的字段（资源分区的 form，新版再加各分区的 formData），
 * 不回传详情里的其他字段；新建时这些字段取默认值（docs/internal/platform/features/components.md §4.10）。
 */
import { asArray, asRecord, readString, type Raw } from '../../mapping/read'

type Body = Record<string, unknown>

const EMPTY_DLC = { dlc_switch: false, dlc_type: 'off', master: {}, slave_list: [] }

/**
 * 网页端保存前的 dealDlcInfo：主包、副包为空时补成 {} 与 []（平台不接受 null）；
 * 新版编辑页在没有开启关联时整体换成默认值。
 */
export function dlcInfo(value: unknown, variant: 'new' | 'legacy'): Body {
  const d = asRecord(value)
  if (!value || (variant === 'new' && !d['dlc_switch']))
    return { ...EMPTY_DLC, master: {}, slave_list: [] }
  return {
    dlc_switch: d['dlc_switch'],
    dlc_type: d['dlc_type'],
    master: d['master'] || {},
    slave_list: d['slave_list'] || []
  }
}
const PE_ID_LISTS = [
  'pe_item_id',
  'pe_emotes_id',
  'pe_mc_item_id',
  'pe_home_cash',
  'pe_frame_id',
  'pe_furniture_id',
  'pe_six_month_vip_id',
  'pe_passport_ten_id',
  'pe_user_background_id',
  'pe_activity_coupon',
  'pe_chat_bubble_id',
  'pe_one_month_vip_id',
  'pe_lottery_chance'
] as const

/** 旧版编辑页资源分区 form 的默认值（网页端编辑页 data 中的 form）。 */
const RESOURCE_DEFAULTS: Body = {
  ai_commands: [],
  dlc_info: EMPTY_DLC,
  pre_review_video: '',
  update_summary: '',
  item_name: '',
  vanity_number: '',
  normal_number: '',
  game_type: '',
  mc_version: [],
  online_platform: [],
  pri_type: null,
  sub_type: null,
  pc_pri_type: null,
  pc_sub_type: null,
  info: '',
  pc_info: '',
  rarity: 0,
  lobby_min_num: 0,
  lobby_max_num: 0,
  lobby_force_max_num: 10,
  lobby_tags: [],
  host: [],
  test_host: [],
  include_map: false,
  tag: [],
  multi_tags: '',
  requirement: [],
  mod_id: 0,
  available_scope: '',
  force_encrypt: false,
  price_type: '',
  price_rank: '',
  trial_duration: 0,
  price: 0,
  ios_price: 0,
  ios_price_type: '',
  ios_jelly_id: '',
  android_price: 0,
  android_price_type: '',
  adv_obtain_num: 0,
  brief: '',
  pe_game_introduction: '',
  game_host: '',
  inner_appoint_online_time: '',
  pure: false,
  java_version: '',
  charge_type: '',
  charge_desc: '',
  activity_desc: '',
  claim_item_enabled: false,
  body_type: '',
  current_change_log: '',
  dyeing_relation: {},
  ...Object.fromEntries(PE_ID_LISTS.map((key) => [key, []])),
  relate_item_id: '',
  relate_item_weak_offline: false,
  mod_version: '',
  is_lobby_competitive: false,
  is_asymmetric: false,
  lobby_player_num: 0,
  lobby_camps: [],
  lobby_normal_mode: false,
  lobby_reconnect_time: 0,
  subject_id: '',
  is_sync: false,
  vip_only: false,
  is_season_mod: false,
  activity_only: false,
  searchable: true,
  is_original: '',
  anti_cheat_enable: 0,
  lobby_commercialize: false,
  version_compatible_enable: false,
  mount_call_enabled: false,
  achievement_enabled: 0,
  achievement_configs: [],
  achievement_background_url: '',
  is_spigot: false,
  corp_proof_image: '',
  banner_pic: '',
  season_begin: 0,
  is_lottery_reward: false,
  item_update_push: true,
  lottery_id: 0,
  is_persona: false,
  is_recommend: false,
  exchange_currency: 0,
  exchange_currency_type: 'ordinary',
  decompose_currency: 0,
  decompose_currency_type: 'ordinary',
  persona_mtypeid: null,
  persona_stypeid: null,
  dyeing: '',
  discount: [],
  need_method_uuid: false,
  need_behaviour_uuid: false,
  dyeing_origin: false,
  is_vip_benefit: false,
  pri_effect_type: null,
  sub_effect_type: null,
  is_test_server: false,
  is_access_by_uid: false,
  is_can_comment: false,
  weak_offline: false,
  weak_offline_reason: '',
  is_quick_upload: false,
  running_status: 'normal',
  white_list: [],
  silent_white_list: [],
  is_joint_activity: false,
  joint_activity_detail: {},
  joint_activity_name: '',
  joint_activity_tag: [],
  collection_id: 0,
  collection_name: '',
  is_official_item: false,
  openbeta_time: null,
  commercial_time: null
}

/**
 * 新版编辑页（PEEditForm）的资源分区用另一份 form（混入模块 2083）：
 * 没有电脑版与服务器相关的字段，多了 AddOn 标签、先行版与畅玩计划字段。
 */
const NOT_IN_PE_FORM = ['game_type', 'host', 'test_host', 'pc_info', 'pc_pri_type', 'pc_sub_type']
const PE_FORM_EXTRA: Body = {
  is_ea: 0,
  label_type_list: [],
  mod_second_type: null,
  pe_is_add_play_plan: false,
  play_plan_expire_month: ''
}
// 新版资源分区不从详情读取、始终用默认值的字段
const PE_FORM_FIXED: Body = { is_quick_upload: false }

const peFormDefaults = (): Body => ({
  ...Object.fromEntries(
    Object.entries(RESOURCE_DEFAULTS).filter(([key]) => !NOT_IN_PE_FORM.includes(key))
  ),
  ...PE_FORM_EXTRA
})

/** 新版编辑页的分区表单在资源分区之外多出的字段及默认值（网页端 resolveDataToMap）。 */
const SECTION_DEFAULTS: Body = {
  item_id: '',
  remove_domain_server_reason: '',
  item_version: '',
  is_domain_server_item: 0,
  sync_pc_flag: false,
  tags: [],
  prerequisite_item_ids: [],
  prerequisite_items: [],
  other_channel_price: 0,
  channel_price_rank: '',
  guide_list: [],
  main_city: false
}

/** 电脑版同步分区的字段及默认值；开启双端同步时随保存放在 sync_item_info 中。 */
const SYNC_DEFAULTS: Body = {
  item_id: '',
  item_name: '',
  category: 'comp',
  include_map: false,
  tag: [],
  requirement: [],
  brief: '',
  game_host: '',
  available_scope: '',
  pri_type: null,
  label_type_list: [],
  sub_type: null,
  mod_second_type: null,
  pri_effect_type: null,
  sub_effect_type: null,
  rarity: '',
  channel: [],
  info: '',
  weak_offline: false,
  weak_offline_reason: ''
}

/** 详情里取值时按布尔处理的字段（网页端用 !! 或 || false 读取）。 */
const BOOLEAN_KEYS = new Set([
  'vip_only',
  'main_city',
  'is_official_item',
  'is_season_mod',
  'is_original',
  'is_persona',
  'is_recommend',
  'need_method_uuid',
  'need_behaviour_uuid',
  'dyeing_origin',
  'activity_only',
  'searchable',
  'is_vip_benefit',
  'is_lottery_reward',
  'is_joint_activity',
  'item_update_push',
  'sync_pc_flag',
  'claim_item_enabled',
  'mount_call_enabled',
  'is_test_server',
  'is_access_by_uid',
  'is_can_comment',
  'weak_offline',
  'is_sync',
  'pure',
  'pe_is_add_play_plan'
])

/** 网页端表单里是布尔值、提交前换成 1 / 0 的开关；平台只收整数。 */
const INTEGER_FLAG_KEYS = new Set(['anti_cheat_enable', 'achievement_enabled'])

/** 编辑时布尔字段按详情取真假（缺失即为假）；其余字段详情缺失时用默认值。新建时全部用默认值。 */
function valueOf(detail: Raw | null, key: string, fallback: unknown): unknown {
  if (!detail) return fallback
  const value = detail[key]
  if (BOOLEAN_KEYS.has(key)) return Boolean(value)
  if (INTEGER_FLAG_KEYS.has(key)) return value ? 1 : 0
  return value === undefined || value === null ? fallback : value
}

function syncInfo(detail: Raw): Body | null {
  const sync = asRecord(detail['sync_item_info'])
  if (!detail['sync_pc_flag'] || Object.keys(sync).length === 0) return null
  const body: Body = Object.fromEntries(
    Object.entries(SYNC_DEFAULTS).map(([key, fallback]) => [key, sync[key] ?? fallback])
  )
  // 网页端提交前去掉槽位的 channel_required
  body['channel'] = asArray(body['channel']).map((c) => {
    const slot = { ...asRecord(c) }
    delete slot['channel_required']
    return slot
  })
  return body
}

/**
 * 以字段表为准取出可回传的字段：详情有值用详情，否则用默认值；详情里字段表之外的键一律不带。
 * 新建时 detail 为 null，得到网页端新建表单的默认值；旧版编辑页只有资源分区的字段。
 */
export function formFields(detail: Raw | null, variant: 'new' | 'legacy'): Body {
  const defaults =
    variant === 'new' ? { ...peFormDefaults(), ...SECTION_DEFAULTS } : RESOURCE_DEFAULTS
  const body: Body = Object.fromEntries(
    Object.entries(defaults).map(([key, fallback]) => [key, valueOf(detail, key, fallback)])
  )
  if (!detail || variant === 'legacy') return body
  Object.assign(body, PE_FORM_FIXED)
  // 网页端：有效月数（≥0）才带，否则为空串，保存前再删掉
  const months = detail['play_plan_expire_month']
  body['play_plan_expire_month'] = typeof months === 'number' && months >= 0 ? months : ''
  body['mod_second_type'] = detail['mod_second_type'] || null
  const sync = syncInfo(detail)
  if (sync) body['sync_item_info'] = sync
  body['is_domain_server_item'] = detail['is_domain_server_item'] ? 1 : 0
  body['prerequisite_item_ids'] = asArray(detail['prerequisite_items']).map((p) =>
    readString(asRecord(p)['item_id'])
  )
  body['dlc_info'] = detail['dlc_info'] ? detail['dlc_info'] : EMPTY_DLC
  // 网页端编辑时先把演示资源原样放进表单，保存前再按是否改动决定去留
  if (detail['demo_info'] !== undefined) body['demo_info'] = detail['demo_info']
  return body
}
