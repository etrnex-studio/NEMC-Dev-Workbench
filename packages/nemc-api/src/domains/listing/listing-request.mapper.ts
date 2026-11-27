import type {
  ListingReviewInput,
  LobbyConfig,
  OnlineInput,
  PerfServiceInput,
  PlayPlanJoin,
  PriceChange,
  SortKeyChange
} from './listing.types'
import { PRICE_CODES } from './listing.mapper'

type Body = Record<string, unknown>

const pad = (n: number): string => String(n).padStart(2, '0')

/** 定时上架时间按本地时间提交，精确到分钟（YYYY-MM-DD HH:mm:00）。 */
export function formatMinute(ms: number): string {
  const d = new Date(ms)
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  return `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`
}

/** 冲突检测范围包含 0（全部）时不发送 conflict_notify_type。 */
export function applyReviewBody(input: ListingReviewInput): Body {
  const body: Body = { apply_review_text: input.text, is_check_apply: input.confirmQueue }
  if (!input.conflict) return body
  body['conflict_notify'] = input.conflict.mode
  if (!input.conflict.scopes.includes(0)) body['conflict_notify_type'] = [...input.conflict.scopes]
  return body
}

export function onlineRequest(input: OnlineInput): {
  action: 'online' | 'appoint_online'
  body: Body
} {
  const platform: Body = input.platform ? { op_platform: input.platform } : {}
  if (input.at === null) return { action: 'online', body: platform }
  return {
    action: 'appoint_online',
    body: { appoint_online_time: formatMinute(input.at), ...platform }
  }
}

export function exemptWeakOfflineBody(reason: string, syncPc: boolean): Body {
  return {
    type: 'weak_offline',
    weak_offline_reason: reason,
    ...(syncPc ? { op_platform: 'all' } : {})
  }
}

/** 档位版带 price_rank，有渠道价时再带渠道价与渠道档位；旧版只有类型与价格。 */
export function priceBody(change: PriceChange): Body {
  const body: Body = { price_type: PRICE_CODES[change.priceType], price: change.price }
  if (change.priceRank !== undefined) body['price_rank'] = change.priceRank
  if (change.channelPrice !== undefined) {
    body['other_channel_price'] = change.channelPrice
    body['channel_price_rank'] = change.channelPriceRank ?? -100
  }
  return body
}

export const PERF_SERVICE_PATHS: Readonly<Record<PerfServiceInput['action'], string>> = {
  apply: 'apply',
  question: 'question',
  cancel: 'cancel_apply'
}

export function perfServiceBody(input: PerfServiceInput, now: number): Body {
  const stamp = Math.floor(now / 1000)
  return {
    feedback: input.feedback,
    feedback_pic: input.images.map((image) => ({ name: image.name, url: image.url, _t: stamp }))
  }
}

const oneLine = (text: string): string => text.replace(/[\r\n]/g, '')

/** 两段配置提交前去掉换行；为空的一段不发送。 */
export function lobbyConfigBody(input: LobbyConfig): Body {
  const body: Body = { config_note: input.note }
  if (input.selfTest.trim()) body['self_test_config'] = oneLine(input.selfTest)
  if (input.obt.trim()) body['obt_config'] = oneLine(input.obt)
  return body
}

export const sortKeyBody = (change: SortKeyChange): Body => ({
  env: change.env === 'selfTest' ? 'self_test' : 'obt',
  key: change.key
})

export const playPlanBody = (join: PlayPlanJoin): Body => ({
  expire_month: join.months,
  item_id_list: [...join.ids]
})
