import type { ListingRow, NemcClient } from '@workbench/nemc-api'
import { isOk, mapOk, ok, type Result } from '@workbench/shared'
import type {
  AgreementView,
  FeedbackGuide,
  FeedbackView,
  ListingContextView,
  ListingPage,
  ListingQuery,
  ListingRowView,
  ListingTexts,
  Page,
  PlayPlanCandidate,
  PriceAdjustView
} from '../../../../shared/dto/listing'
import { htmlToText } from '../../../infra/html-text'
import type { PlatformGate } from '../webapp.context'

type Setting = Result<Readonly<Record<string, unknown>>>

const read = (setting: Setting | undefined, key: string): string => {
  const value = setting && isOk(setting) ? setting.value[key] : undefined
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

export function toRowView(row: ListingRow): ListingRowView {
  const { platformOfflineReasonHtml, ...rest } = row
  return { ...rest, platformOfflineReason: htmlToText(platformOfflineReasonHtml) }
}

export async function listPage(
  client: NemcClient,
  query: ListingQuery
): Promise<Result<ListingPage>> {
  return mapOk(await client.listing.list(query), (page) => ({
    total: page.total,
    items: page.items.map(toRowView)
  }))
}

/** 按 ID 搜索时每次取的条数：搜索同时匹配名称，ID 完全一致的那一行可能不在第一条。 */
const ROWS_SPAN = 10
const ROWS_CONCURRENCY = 5

/**
 * 指定组件在上架列表中的行（项目平台页用，与列表页同一套操作规则）：并发按 ID 搜索（限流并发），
 * 只取 ID 完全一致的行；找不到的组件（例如不属于当前账号）不返回。
 */
export async function rowsByIds(
  client: NemcClient,
  ids: readonly string[]
): Promise<Result<ListingRowView[]>> {
  const results = new Array<Result<ListingRowView | null>>(ids.length)
  let next = 0
  let failed: Result<never> | null = null
  const worker = async (): Promise<void> => {
    while (next < ids.length && !failed) {
      const i = next++
      const id = ids[i] as string
      const page = await client.listing.list({
        start: 0,
        span: ROWS_SPAN,
        keyword: id,
        statuses: [],
        types: [],
        playPlan: null,
        sort: null
      })
      if (!isOk(page)) {
        failed ??= page
        return
      }
      const row = page.value.items.find((r) => r.id === id)
      results[i] = ok(row ? toRowView(row) : null)
    }
  }
  await Promise.all(Array.from({ length: Math.min(ROWS_CONCURRENCY, ids.length) }, worker))
  if (failed) return failed
  const rows: ListingRowView[] = []
  for (const r of results) {
    if (r && isOk(r) && r.value) rows.push(r.value)
  }
  return ok(rows)
}

/** 畅玩计划候选只交给界面 ID、名称与类别。 */
export async function playPlanCandidates(
  client: NemcClient,
  query: { keyword: string; start: number; span: number }
): Promise<Result<Page<PlayPlanCandidate>>> {
  return mapOk(await client.listing.playPlanCandidates(query), (page) => ({
    total: page.total,
    items: page.items.map((r) => ({ id: r.id, name: r.name, type: r.type }))
  }))
}

const settings = (client: NemcClient, names: readonly string[]): Promise<Setting[]> =>
  Promise.all(names.map((name) => client.siteConfig.setting(name)))

/** 只取状态类文案（排队人数、取消排队的后果）与数值配置；平台的规则说明不在工作台显示。 */
async function texts(client: NemcClient): Promise<ListingTexts> {
  const [queue, perf] = await settings(client, [
    'async_wait_queue_setting',
    'item_performance_service_apply'
  ])
  return {
    queueTooLong: htmlToText(read(queue, 'queue_too_long_notify')),
    queueCancel: htmlToText(read(queue, 'queue_cancel_notify')),
    perfServiceMonthly: Number(read(perf, 'times_per_month')) || 0
  }
}

/** 队列提示：配置文案与队列长度都有值才显示（components.md §4.1）。 */
async function queueNotice(client: NemcClient): Promise<string> {
  const [setting, length] = await Promise.all([
    client.siteConfig.setting('async_wait_queue_setting'),
    client.listing.queueLength()
  ])
  const template = read(setting, 'queue_total_length_notify')
  if (!template || !isOk(length) || length.value <= 0) return ''
  return htmlToText(template).replace('{{queue_length}}', String(length.value))
}

/** 页面初始化：账号开关读取失败时整页不可用，其余配置缺失时降级为空文案。 */
export async function loadContext(gate: PlatformGate): Promise<Result<ListingContextView>> {
  const demo = (await gate.demo()) === true
  return gate.read((c) => listingContext(c, demo))
}

export async function listingContext(
  client: NemcClient,
  demo: boolean
): Promise<Result<ListingContextView>> {
  // 一次往返：账号开关与其余配置同时请求（相同的配置请求由读缓存合并）
  const [account, types, notice, price, pageTexts] = await Promise.all([
    client.listing.account(),
    client.siteConfig.peItemTypes(),
    queueNotice(client),
    client.listing.priceSetting(),
    texts(client)
  ])
  if (!isOk(account)) return account
  return ok({
    demo,
    account: account.value,
    typeNames: isOk(types) ? types.value : {},
    queueNotice: notice,
    priceRankSwitch: isOk(price) && price.value.rankSwitch,
    texts: pageTexts
  })
}

function feedbackGuide(packErrorCode: number, text: string): FeedbackGuide {
  if (packErrorCode === 41) return 'pricing'
  return text.includes('打包失败') || text.includes('uuid') ? 'pack' : 'suggest'
}

export async function feedbackView(client: NemcClient, id: string): Promise<Result<FeedbackView>> {
  const [feedback, upload] = await Promise.all([
    client.listing.feedback(id),
    client.siteConfig.setting('resource_upload_instruction')
  ])
  if (!isOk(feedback)) return feedback
  const text = htmlToText(feedback.value.html)
  return ok({
    text,
    guide: feedbackGuide(feedback.value.packErrorCode, feedback.value.html),
    packGuideUrl: read(upload, 'pack_instruction_link')
  })
}

/** 档位版条件：运营开关或账号 use_price_rank；渠道价只对钻石与自定义钻石（components.md §4.3.12）。 */
export async function priceAdjustView(
  client: NemcClient,
  id: string
): Promise<Result<PriceAdjustView>> {
  const [price, setting, account] = await Promise.all([
    client.listing.itemPrice(id),
    client.listing.priceSetting(),
    client.listing.account()
  ])
  if (!isOk(price)) return price
  if (!isOk(setting)) return setting
  if (!isOk(account)) return account
  const diamond = price.value.priceType === 'diamond' || price.value.priceType === 'customDiamond'
  return ok({
    price: price.value,
    rankMode: setting.value.rankSwitch || account.value.usePriceRank,
    ranks: setting.value.ranks,
    channel: account.value.channelPrice && diamond,
    tip: htmlToText(setting.value.adjustTipHtml)
  })
}

/** 畅玩计划协议：读取后记录已查看（写操作经门槛记日志）。 */
export function loadPlayPlanAgreement(gate: PlatformGate): Promise<Result<AgreementView>> {
  return gate.read((c) =>
    playPlanAgreement(c, (type) =>
      gate.write('postAgreementView', (w) => w.agreements.markViewed(type))
    )
  )
}

/** 畅玩计划协议按账号类型取不同版本；查看记录失败不影响阅读。 */
async function playPlanAgreement(
  client: NemcClient,
  markViewed: (type: string) => Promise<unknown>
): Promise<Result<AgreementView>> {
  const account = await client.listing.account()
  if (!isOk(account)) return account
  const type = `subscription_dev_agreement_${account.value.individual ? 1 : 2}`
  const agreement = await client.agreements.get(type)
  if (!isOk(agreement)) return agreement
  await markViewed(type)
  return ok({ text: htmlToText(agreement.value.html), updatedAt: agreement.value.updatedAt })
}
