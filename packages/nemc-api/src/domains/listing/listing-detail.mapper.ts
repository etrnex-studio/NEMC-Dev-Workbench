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
  ListingConsts,
  ListingDemoResource,
  ListingDetail,
  ListingDiscount,
  ListingResourceFile,
  ListingVideo
} from './listing.types'
import { readTime, toItemPrice, toStatus } from './listing.mapper'

const records = (value: unknown): Raw[] => asArray(value).map(asRecord)
const names = (value: unknown, key: string): string[] =>
  records(value)
    .map((r) => readString(r[key]))
    .filter(Boolean)

const files = (value: unknown): ListingResourceFile[] =>
  records(value).map((r) => ({
    name: readString(r['res_name']),
    addVersion: readFlag(r['add_version'])
  }))

function discounts(value: unknown): ListingDiscount[] {
  return records(value).map((r) => ({
    discount: readNumber(r['discount']),
    vipDiscount: readNumber(r['vip_discount']),
    beginAt: readSeconds(r['begin_at']),
    endAt: readSeconds(r['end_at'])
  }))
}

function demoResource(raw: Raw, mainFiles: ListingResourceFile[]): ListingDemoResource | null {
  const demo = asRecord(raw['demo_info'])
  const id = readString(demo['demo_id'])
  if (!id) return null
  // 网页端模板误用主包的 res；试玩包自带 res 时以它为准（components.md §9 第 8 条）
  const own = files(demo['res'])
  return {
    id,
    name: readString(demo['demo_name']),
    type: readNumber(demo['pri_type'], readNumber(raw['pri_type'])),
    trialDuration: readNumber(demo['trial_duration']),
    trialDeadline: readSeconds(demo['trial_deadline']),
    files: own.length > 0 ? own : mainFiles
  }
}

function jointActivity(raw: Raw): ListingDetail['jointActivity'] {
  if (!readFlag(raw['is_joint_activity'])) return null
  const detail = asRecord(raw['joint_activity_detail'])
  return { show: readString(detail['show']), tags: Object.keys(asRecord(detail['tag'])) }
}

function dyeingRelation(value: unknown): ListingDetail['dyeingRelation'] {
  return Object.entries(asRecord(value)).map(([id, count]) => ({ id, count: readNumber(count) }))
}

const videos = (value: unknown): ListingVideo[] =>
  records(value).map((r) => ({
    url: readString(r['url']),
    coverUrl: readString(r['cover']),
    size: readNumber(r['size'])
  }))

function identity(raw: Raw) {
  return {
    id: readString(raw['item_id']),
    name: readString(raw['item_name']),
    status: toStatus(raw['status']),
    version: readString(raw['item_version']),
    normalNumber: readString(raw['normal_number']),
    vanityNumber: readString(raw['vanity_number']),
    mainCity: readFlag(raw['main_city']),
    domainServer: readFlag(raw['is_domain_server_item']),
    innerScheduledAt: readTime(raw['inner_appoint_online_time']),
    collectionName: readNumber(raw['collection_id']) ? readString(raw['collection_name']) : '',
    vipOnly: readFlag(raw['vip_only']),
    officialItem: readFlag(raw['is_official_item']),
    seasonMod: readFlag(raw['is_season_mod']),
    playPlan: readFlag(raw['pe_is_add_play_plan']),
    playPlanMonths: readNumber(raw['play_plan_expire_month'], -1)
  }
}

function attributes(raw: Raw) {
  return {
    original: readFlag(raw['is_original']),
    proofImageUrl: readString(raw['corp_proof_image']),
    dyeingOrigin: readFlag(raw['dyeing_origin']),
    dyeingRelation: dyeingRelation(raw['dyeing_relation']),
    dyeing: readString(raw['dyeing']),
    relatedItemId: readString(raw['relate_item_id']),
    jointActivity: jointActivity(raw),
    tags: names(raw['tags'], 'name'),
    prerequisites: names(raw['prerequisite_items'], 'item_name'),
    price: toItemPrice(raw),
    adCount: readNumber(raw['adv_obtain_num']),
    discounts: discounts(raw['discount']),
    activityDesc: readString(raw['activity_desc'])
  }
}

function resource(raw: Raw) {
  const mainFiles = files(raw['res'])
  return {
    type: readNumber(raw['pri_type']),
    subType: readNumber(raw['sub_type']),
    secondType: readNumber(raw['mod_second_type']),
    labels: asArray(raw['label_type_list']).map((v) => readNumber(v)),
    rarity: readNumber(raw['rarity']),
    antiCheat: readFlag(raw['anti_cheat_enable']),
    achievement: readFlag(raw['achievement_enabled']),
    lobbyTags: asArray(raw['lobby_tags']).map((v) => readNumber(v)),
    trialDuration: readNumber(raw['trial_duration']),
    modVersion: readString(raw['mod_version']),
    bodyType: readString(raw['body_type']),
    files: mainFiles,
    demo: demoResource(raw, mainFiles)
  }
}

function media(raw: Raw) {
  return {
    infoHtml: readString(raw['info']),
    updateSummary: readString(raw['update_summary']),
    images: records(raw['channel'])
      .map((r) => ({ slotId: readNumber(r['channel_id']), url: readString(r['channel_url']) }))
      .filter((image) => image.url),
    bannerUrl: readString(raw['banner_pic']),
    videos: videos(raw['video_info_list'])
  }
}

export function toDetail(data: unknown): ListingDetail {
  const raw = asRecord(data)
  return { ...identity(raw), ...attributes(raw), ...resource(raw), ...media(raw) }
}

const titleTable = (value: unknown): Record<number, string> =>
  Object.fromEntries(records(value).map((r) => [readNumber(r['id']), readString(r['title'])]))

/** 分组的名称表（键为上级编号）合并成一张。 */
const groupedTable = (value: unknown): Record<number, string> =>
  Object.assign({}, ...Object.values(asRecord(value)).map(titleTable)) as Record<number, string>

/** 按次类别提取皮肤等体型 ID 到标题的映射。 */
function bodyTypeTable(value: unknown): Record<number, Record<string, string>> {
  const subs = Object.values(asRecord(value)).flatMap(records)
  const entries = subs.flatMap((sub) => {
    const items = records(sub['body_type'])
      .map((b) => [readString(b['id']), readString(b['title'])] as const)
      .filter(([id]) => id !== '')
    return items.length ? [[readNumber(sub['id']), Object.fromEntries(items)] as const] : []
  })
  return Object.fromEntries(entries)
}

export function toConsts(data: unknown): ListingConsts {
  const d = asRecord(data)
  return {
    types: titleTable(asRecord(d['pri_type'])['pe']),
    subTypes: groupedTable(asRecord(d['sub_type'])['pe']),
    secondTypes: {
      ...groupedTable(d['mod_second_type']),
      ...groupedTable(d['realms_only_play_type'])
    },
    labels: groupedTable(d['label_type']),
    slots: records(asRecord(d['channel'])['pe']).map((r) => ({
      id: readNumber(r['id']),
      title: readString(r['title'])
    })),
    rarities: Object.fromEntries(
      records(d['item_rarities']).map((r) => [readNumber(r['rarity']), readString(r['title'])])
    ),
    lobbyTags: titleTable(d['lobby_tags']),
    bodyTypes: bodyTypeTable(asRecord(d['sub_type'])['pe'])
  }
}
