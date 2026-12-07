import { voucherBody } from '../../files/filepicker'
import { asArray, asRecord, readNumber, readString, type Raw } from '../../mapping/read'
import { dlcInfo, formFields } from './editor-save-fields'
import type {
  EditorDiscount,
  EditorSaveInput,
  LobbyInput,
  MediaInput,
  ResourceInput
} from './editor.types'

type Body = Record<string, unknown>

const PAID_TYPES = ['diamond', 'point', 'unrestricted_diamond']
const PREREQUISITE = 9
const LOBBY = 6
const ADDON = 2

/** keep 取原值；upload 取签名对象；null 表示移除。 */
function media(input: MediaInput, original: unknown): unknown {
  if (input === null) return ''
  return input.kind === 'keep' ? original : voucherBody(input.voucher)
}

/** 推广图与证明截图只发地址：网页端取上传响应里的 url（JSON.parse(body).url）。 */
function mediaUrl(input: MediaInput, original: unknown): unknown {
  if (input === null) return ''
  if (input.kind === 'keep') return original
  return readString(asRecord(parseJson(input.voucher.body))['url'])
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function toDiscount(d: EditorDiscount): Body {
  return {
    discount: d.discount,
    ...(d.vipDiscount === null ? {} : { vip_discount: d.vipDiscount }),
    ...(d.channelDiscount === null ? {} : { channel_discount: d.channelDiscount }),
    ...(d.channelVipDiscount === null ? {} : { channel_vip_discount: d.channelVipDiscount }),
    begin_at: Math.floor(d.beginAt / 1000),
    end_at: Math.floor(d.endAt / 1000)
  }
}

/** 保留原文件时回传 res_info、cdn_info、cdn_url（docs/internal/platform/features/components.md §4.9.2）。 */
/** 资源包列表（res）；成就配置包（achievement_configs）用同一种条目。 */
function resources(list: readonly ResourceInput[], base: Raw, key = 'res'): Body[] {
  const originals = asArray(base[key]).map(asRecord)
  return list.flatMap((r): Body[] => {
    if (r.kind === 'upload') {
      return [
        {
          res_url: voucherBody(r.voucher),
          res_name: r.name,
          mc_version: [],
          add_version: r.addVersion
        }
      ]
    }
    const o = originals.find((x) => readString(x['res_id']) === r.id)
    if (!o) return []
    const kept: Body = {
      res_id: r.id,
      res_url: o['post_res_url'] ?? o['res_url'],
      res_name: o['res_name'],
      mc_version: o['mc_version'] ?? [],
      add_version: r.addVersion
    }
    for (const key of ['res_info', 'cdn_info', 'cdn_url']) if (key in o) kept[key] = o[key]
    return [kept]
  })
}

function channels(input: EditorSaveInput['channels'], base: Raw, versions: Raw): Body[] {
  const originals = asArray(base['channel']).map(asRecord)
  return Object.entries(input).flatMap(([id, value]): Body[] => {
    const original = originals.find((o) => String(readNumber(o['channel_id'])) === id)
    const url = media(value, original?.['channel_url'])
    if (!url) return []
    return [{ channel_id: Number(id), channel_url: url, version: readNumber(versions[id], 1) }]
  })
}

function videos(input: EditorSaveInput['video'], base: Raw): unknown[] | undefined {
  if (!input) return undefined
  const old = asRecord(asArray(base['video_info_list'])[0])
  const url = media(input.video, old['url'])
  const cover = media(input.cover, old['cover'])
  if (!url && !cover) return []
  const size = input.video?.kind === 'upload' ? input.video.size : readNumber(old['size'])
  return [{ url, size, cover }]
}

/** 界面没有显示的字段（null）不写入，保留详情原值。 */
const when = <T>(value: T | null, fn: (v: T) => Body): Body => (value === null ? {} : fn(value))

function membership(input: EditorSaveInput, base: Raw): Body {
  const leaving = (v: boolean) =>
    !v && readNumber(base['is_domain_server_item']) === 1
      ? { remove_domain_server_reason: input.removeDomainReason }
      : {}
  return {
    ...when(input.domainServer, (v) => ({ is_domain_server_item: v ? 1 : 0, ...leaving(v) })),
    ...when(input.collection, (c) => ({
      collection_id: c ? c.id : 0,
      collection_name: c ? c.name : ''
    })),
    ...when(input.officialItem, (v) => ({ is_official_item: v })),
    ...when(input.joint, (j) => ({
      is_joint_activity: j !== false,
      joint_activity_name: j ? j.name : '',
      joint_activity_tag: j ? [...j.tags] : []
    }))
  }
}

function basics(input: EditorSaveInput, base: Raw): Body {
  return {
    item_name: input.name,
    activity_desc: input.activityDesc,
    ...membership(input, base),
    is_original: input.original,
    ...(input.original
      ? {}
      : { corp_proof_image: mediaUrl(input.proof, base['corp_proof_image']) }),
    ...when(input.tags, (tags) => ({ tags: tags.map((name) => ({ name, source: 0 })) })),
    prerequisite_item_ids: input.prerequisiteId ? [input.prerequisiteId] : [],
    ...when(input.syncPc, (v) => ({ sync_pc_flag: v }))
  }
}

function pricing(input: EditorSaveInput): Body {
  const b: Body = {
    price_type: input.priceType,
    price: input.price,
    price_rank: input.priceRank
  }
  if (input.channelPrice) {
    b['other_channel_price'] = input.channelPrice.price
    b['channel_price_rank'] = input.channelPrice.rank
  }
  if (PAID_TYPES.includes(input.priceType)) b['discount'] = input.discounts.map(toDiscount)
  return b
}

function addon(input: EditorSaveInput): Body {
  if (input.priType !== ADDON) return {}
  return {
    mod_second_type: input.modSecondType ?? 0,
    ...(input.variant === 'new' ? { label_type_list: [...input.labels] } : {})
  }
}

function category(input: EditorSaveInput): Body {
  return {
    pri_type: input.priType,
    sub_type: input.subType ?? 0,
    ...addon(input),
    ...when(input.effects, (e) => ({ pri_effect_type: e.pri, sub_effect_type: e.sub })),
    ...when(input.rarity, (rarity) => ({ rarity })),
    ...when(input.playPlan, (p) => ({
      pe_is_add_play_plan: p !== false,
      ...(p ? { play_plan_expire_month: p.months } : {})
    })),
    ...when(input.ea, (v) => ({ is_ea: v ? 1 : 0 })),
    ...when(input.mountCall, (v) => ({ mount_call_enabled: v })),
    ...when(input.modVersion, (v) => ({ mod_version: v })),
    body_type: input.bodyType ?? ''
  }
}

/** 成就：没有权限（null）时保留详情里的值；关闭时由 normalizeLobby 清空配置。 */
function achievement(value: LobbyInput['achievement'], base: Raw): Body {
  if (value === null) return {}
  if (value === false) return { achievement_enabled: false }
  return {
    achievement_enabled: true,
    achievement_configs: resources([value.config], base, 'achievement_configs'),
    achievement_background_url: mediaUrl(value.background, base['achievement_background_url'])
  }
}

/** 联机大厅专属项：界面没有显示（null）的项保留详情里的值；开启商业化时价格档位为 -1（与网页端相同）。 */
function lobby(input: EditorSaveInput, base: Raw): Body {
  const l = input.lobby
  if (!l) return {}
  return {
    anti_cheat_enable: l.antiCheat,
    lobby_commercialize: l.commercial,
    ...(l.commercial ? { price_rank: -1 } : {}),
    ...when(l.sync, (v) => ({ is_sync: v })),
    ...achievement(l.achievement, base),
    ...when(l.players, (p) => ({
      lobby_min_num: p.min,
      lobby_max_num: p.max,
      lobby_force_max_num: p.limit
    })),
    ...when(l.tags, (tags) => ({ lobby_tags: [...tags], is_lobby_competitive: l.competitive }))
  }
}

function content(input: EditorSaveInput, base: Raw, isNew: boolean): Body {
  const b: Body = { update_summary: input.updateSummary }
  if (input.infoHtml !== null) b['info'] = input.infoHtml
  b['guide_list'] = isNew
    ? input.guides.map((g) => ({
        guide_id: g.tempId,
        status: 'init',
        title: g.title,
        content: g.contentHtml
      }))
    : (base['guide_list'] ?? [])
  if (input.weakOffline) {
    b['weak_offline'] = input.weakOffline.enabled
    b['weak_offline_reason'] = input.weakOffline.enabled ? input.weakOffline.reason : ''
  }
  return b
}

function mediaFields(input: EditorSaveInput, base: Raw, versions: Raw): Body {
  const b: Body = {
    res: resources(input.resources, base),
    channel: channels(input.channels, base, versions)
  }
  b['banner_pic'] = mediaUrl(input.banner, base['banner_pic'])
  const video = videos(input.video, base)
  if (video) b['video_info_list'] = video
  return b
}

const isNil = (value: unknown): boolean => value === null || value === undefined

/** 编辑时标签没有改动就不发送（网页端比较初始标签）。 */
function sameTags(body: Body, base: Raw | null): boolean {
  if (!base) return false
  const names = (list: unknown) => asArray(list).map((t) => readString(asRecord(t)['name']))
  return JSON.stringify(names(body['tags'])) === JSON.stringify(names(base['tags']))
}

/** 定时上架时间：有值时换成毫秒，没有值时不发送。 */
function appointTime(value: unknown): number | null {
  if (typeof value === 'number' && value > 0) return value
  const ms = typeof value === 'string' && value ? new Date(value.replace(' ', 'T')).getTime() : NaN
  return Number.isNaN(ms) ? null : ms
}

/** 与网页端 getData 与 dealFormData 的整理规则一致（docs/internal/platform/features/components.md §4.10）。 */
function normalize(body: Body, input: EditorSaveInput, base: Raw | null): void {
  const drop = (keys: readonly string[], condition: boolean) => {
    if (condition) for (const key of keys) delete body[key]
  }
  drop(['corp_proof_image'], input.original || Boolean(body['main_city']))
  if (input.permissions.dlc) body['dlc_info'] = dlcInfo(body['dlc_info'], input.variant)
  else delete body['dlc_info']
  drop(['ai_commands'], !input.permissions.aiCommands)
  drop(['play_plan_expire_month'], body['play_plan_expire_month'] === '')
  drop(['pre_review_video'], body['pre_review_video'] === '')
  drop(['relate_item_id', 'relate_item_weak_offline'], !body['relate_item_id'])
  drop(['demo_info'], !demoChanged(body['demo_info']))
  drop(['pri_effect_type'], isNil(body['pri_effect_type']))
  drop(['sub_effect_type'], isNil(body['sub_effect_type']))
  drop(['tags'], sameTags(body, base))
  const appoint = appointTime(body['inner_appoint_online_time'])
  if (appoint === null) delete body['inner_appoint_online_time']
  else body['inner_appoint_online_time'] = appoint
  for (const key of ['price_rank', 'channel_price_rank']) if (body[key] === '') body[key] = -100
  body['subject_id'] = body['subject_id'] || null
  if (![1, 2, 3].includes(input.priType)) body['guide_list'] = []
  for (const key of ['persona_mtypeid', 'persona_stypeid']) body[key] = body[key] || 0
}

const demoChanged = (demo: unknown): boolean => {
  const d = asRecord(demo)
  return Boolean(d['is_change']) || Boolean(readString(d['demo_id']))
}

/** 只有 AddOn 带扩展次类别（缺省 0）；商业化的联机大厅不发送次类别。 */
function normalizeSubTypes(body: Body, input: EditorSaveInput): void {
  if (input.priType !== ADDON) delete body['mod_second_type']
  else body['mod_second_type'] = body['mod_second_type'] || 0
  if (input.priType === LOBBY && body['lobby_commercialize']) delete body['sub_type']
}

/**
 * 联机大厅与已同步联机大厅的地图（is_sync）保留联机大厅字段，其余复位；
 * 成就开关只收整数 1 / 0（发布尔值时平台返回 Not a valid integer），关闭时清空成就配置。
 */
function normalizeLobby(body: Body, input: EditorSaveInput): void {
  const lobby = input.priType === LOBBY || body['is_sync'] === true
  if (!lobby) {
    Object.assign(body, {
      is_lobby_competitive: false,
      lobby_min_num: 0,
      lobby_max_num: 0,
      lobby_force_max_num: 10,
      lobby_tags: []
    })
  }
  const achievement = lobby && Boolean(body['achievement_enabled'])
  body['achievement_enabled'] = achievement ? 1 : 0
  if (!achievement) Object.assign(body, { achievement_configs: [], achievement_background_url: '' })
}

function normalizeByType(body: Body, input: EditorSaveInput): void {
  normalizeSubTypes(body, input)
  normalizeLobby(body, input)
  body['anti_cheat_enable'] = body['anti_cheat_enable'] ? 1 : 0
  if (input.priType === PREREQUISITE) {
    Object.assign(body, {
      price_type: 'free',
      price: 0,
      achievement_enabled: 0,
      anti_cheat_enable: 0
    })
    for (const key of ['sub_type', 'relate_item_id', 'pri_effect_type', 'sub_effect_type'])
      body[key] = body[key] || 0
    delete body['discount']
  }
  if (!input.channelPrice || !body['other_channel_price']) {
    delete body['other_channel_price']
    delete body['channel_price_rank']
  }
  if (!PAID_TYPES.includes(String(body['price_type']))) delete body['discount']
}

/**
 * 保存请求体：以编辑表单的字段表为底（详情只取表内字段，新建取默认值），叠加表单的修改，再按网页端规则整理。
 * versions 为槽位 ID 到 mc_consts 中 version 的映射。
 */
export function toSaveBody(input: EditorSaveInput, base: Raw | null, versions: Raw): Body {
  const origin: Raw = base ?? {}
  const body: Body = formFields(base, input.variant)
  Object.assign(
    body,
    basics(input, origin),
    pricing(input),
    category(input),
    lobby(input, origin),
    content(input, origin, base === null),
    mediaFields(input, origin, versions),
    {
      mc_version: origin['mc_version'] ?? [],
      charge_type: input.chargeType,
      charge_desc: `${input.name}付费备注`
    }
  )
  if (input.tags === null) delete body['tags']
  normalize(body, input, base)
  normalizeByType(body, input)
  return body
}
