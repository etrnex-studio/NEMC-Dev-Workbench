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
  EditorDetail,
  EditorDiscount,
  EditorLobby,
  EditorResource
} from './editor.types'

const nullableNumber = (value: unknown): number | null => {
  const n = readNumber(value, Number.NaN)
  return Number.isNaN(n) || value === '' ? null : n
}

const nullableBodyType = (value: unknown): BodyTypeId | null => {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  return typeof value === 'string' && value !== '' ? value : null
}

/** 平台时间字段的格式不确定（docs/internal/platform/features/components.md §9），只做 Date 解析。 */
function readTime(value: unknown): number | null {
  if (typeof value === 'number') return value > 1e12 ? value : value * 1000
  const text = readString(value)
  if (!text) return null
  const ms = new Date(text.replace(' ', 'T')).getTime()
  return Number.isNaN(ms) ? null : ms
}

/** 已保存的文件可能是地址字符串，也可能是 {url}。 */
const fileUrl = (value: unknown): string =>
  typeof value === 'string' ? value : readString(asRecord(value)['url'])

function toDiscount(value: unknown): EditorDiscount {
  const o = asRecord(value)
  return {
    discount: readNumber(o['discount']),
    vipDiscount: nullableNumber(o['vip_discount']),
    channelDiscount: nullableNumber(o['channel_discount']),
    channelVipDiscount: nullableNumber(o['channel_vip_discount']),
    beginAt: readSeconds(o['begin_at']) ?? 0,
    endAt: readSeconds(o['end_at']) ?? 0
  }
}

function media(d: Raw) {
  const video = asRecord(asArray(d['video_info_list'])[0])
  return {
    proofUrl: fileUrl(d['corp_proof_image']),
    channels: asArray(d['channel']).map((v) => {
      const o = asRecord(v)
      return { id: readNumber(o['channel_id']), url: fileUrl(o['channel_url']) }
    }),
    videoUrl: fileUrl(video['url']),
    videoCoverUrl: fileUrl(video['cover']),
    bannerUrl: fileUrl(d['banner_pic'])
  }
}

function pricing(d: Raw) {
  return {
    priceType: readString(d['price_type']),
    price: readNumber(d['price']),
    priceRank: readNumber(d['price_rank'], -100),
    channelPrice: readNumber(d['other_channel_price']),
    channelPriceRank: readNumber(d['channel_price_rank'], -100),
    discounts: asArray(d['discount']).map(toDiscount),
    discountActivityStatus: readString(d['discount_activity_status'])
  }
}

function category(d: Raw) {
  return {
    priType: nullableNumber(d['pri_type']),
    subType: nullableNumber(d['sub_type']),
    modSecondType: nullableNumber(d['mod_second_type']) || null,
    bodyType: nullableBodyType(d['body_type']),
    priEffect: nullableNumber(d['pri_effect_type']),
    subEffect: nullableNumber(d['sub_effect_type']),
    labels: asArray(d['label_type_list']).map((v) => readNumber(v)),
    rarity: nullableNumber(d['rarity']) || null
  }
}

function membership(d: Raw) {
  const joint = d['is_joint_activity']
  const plan = readFlag(d['pe_is_add_play_plan'])
  const months = nullableNumber(d['play_plan_expire_month'])
  const expire = readSeconds(d['play_plan_expire_time'])
  return {
    tags: asArray(d['tags']).map((v) => readString(asRecord(v)['name'])),
    prerequisite: (() => {
      const first = asRecord(asArray(d['prerequisite_items'])[0])
      const id = readString(first['item_id'])
      return id ? { id, name: readString(first['item_name']) } : null
    })(),
    playPlan: plan,
    playPlanMonths: plan && months !== null && months >= 0 ? months : null,
    playPlanExpireAt: expire && expire > 0 ? expire : null,
    domainServer: readNumber(d['is_domain_server_item']) === 1,
    collectionId: readNumber(d['collection_id']),
    collectionName: readString(d['collection_name']),
    officialItem: readFlag(d['is_official_item']),
    jointActivity: joint === '' || joint === undefined || joint === null ? null : readFlag(joint),
    jointName: readString(d['joint_activity_name']),
    jointTags: Object.keys(asRecord(asRecord(d['joint_activity_detail'])['tag']))
  }
}

function toResource(value: unknown): EditorResource {
  const o = asRecord(value)
  return {
    id: readString(o['res_id']),
    name: readString(o['res_name']),
    addVersion: o['add_version'] === undefined ? true : readFlag(o['add_version'])
  }
}

/** 联机大厅专属项；成就开关与反作弊在详情里可能是 1 / 0。 */
function lobby(d: Raw): EditorLobby {
  const [config] = asArray(d['achievement_configs'])
  return {
    antiCheat: readFlag(d['anti_cheat_enable']),
    commercial: readFlag(d['lobby_commercialize']),
    achievement: readFlag(d['achievement_enabled']),
    achievementConfig: config === undefined ? null : toResource(config),
    achievementBackgroundUrl: fileUrl(d['achievement_background_url']),
    minNum: readNumber(d['lobby_min_num']),
    maxNum: readNumber(d['lobby_max_num']),
    forceMaxNum: readNumber(d['lobby_force_max_num'], 10),
    tags: asArray(d['lobby_tags']).map((v) => readNumber(v)),
    competitive: readFlag(d['is_lobby_competitive'])
  }
}

function online(d: Raw) {
  const mount = d['mount_call_enabled']
  return {
    weakOffline: readFlag(d['weak_offline']),
    weakOfflineReason: readString(d['weak_offline_reason']),
    syncPc: readFlag(d['sync_pc_flag']),
    lobbySync: readFlag(d['is_sync']),
    ea: readFlag(d['is_ea']),
    demoId: readString(asRecord(d['demo_info'])['demo_id']),
    mountCall: mount === undefined || mount === null || mount === '' ? null : readFlag(mount),
    modVersion: readString(d['mod_version']),
    lobby: lobby(d),
    guides: asArray(d['guide_list']).map((v) => {
      const o = asRecord(v)
      return {
        id: readString(o['guide_id']),
        status: readString(o['status']),
        title: readString(o['title'])
      }
    }),
    vipOnly: readFlag(d['vip_only']),
    mainCity: readFlag(d['main_city'])
  }
}

/** items/categories/pe/{id} → 编辑页使用的字段；文件保留平台原地址，由调用方过滤。 */
export function toEditorDetail(data: unknown, itemId: string): EditorDetail {
  const d = asRecord(data)
  return {
    itemId: readString(d['item_id'], itemId) || itemId,
    name: readString(d['item_name']),
    version: readString(d['item_version']),
    normalNumber: readString(d['normal_number']),
    vanityNumber: readString(d['vanity_number']),
    status: readString(d['status']),
    onlineTime: readTime(d['online_time']),
    ...category(d),
    original: readFlag(d['is_original']),
    ...pricing(d),
    activityDesc: readString(d['activity_desc']),
    infoHtml: readString(d['info']),
    updateSummary: readString(d['update_summary']),
    resources: asArray(d['res']).map(toResource),
    ...media(d),
    ...membership(d),
    ...online(d)
  }
}
