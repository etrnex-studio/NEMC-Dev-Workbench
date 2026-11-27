import {
  PLATFORM_LOGIN_URL,
  type IncentiveActivityDetail,
  type IncentiveActivitySummary,
  type NemcClient,
  type Page
} from '@workbench/nemc-api'
import { isOk, mapOk, ok, type Result } from '@workbench/shared'
import type {
  IncentiveActivityCard,
  IncentiveActivityView,
  IncentiveOverview
} from '../../../../shared/dto/incentive'
import { htmlToText } from '../../../infra/html-text'
import { safeImageUrl } from '../../../infra/image-url'
import type { PlatformGate } from '../webapp.context'

/** 网页端自身的域名（含测试域）。 */
const WEBAPP_HOST = /(^|\.)webapp\.163\.com$/i

function httpsUrl(value: string): URL | null {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url : null
  } catch {
    return null
  }
}

/**
 * 公告与横幅的跳转地址：https 外链原样打开；网页端站内路径（含 # 之后的部分）换成开发者平台网页地址，
 * 由系统浏览器打开；其余（http、空值）不跳转。
 */
export function toIncentiveLink(raw: string): string | null {
  const value = raw.trim()
  if (!value) return null
  if (/^https?:\/\//i.test(value)) return httpsUrl(value)?.toString() ?? null
  const hash = value.indexOf('#')
  const path = (hash >= 0 ? value.slice(hash + 1) : value).replace(/^\/?/, '/')
  const page = new URL(`/#${path}`, PLATFORM_LOGIN_URL)
  return WEBAPP_HOST.test(page.hostname) ? page.toString() : null
}

/** 激励配置与账户信息都读取成功才返回。 */
export async function loadOverview(
  client: NemcClient,
  demo: boolean
): Promise<Result<IncentiveOverview>> {
  const [config, account] = await Promise.all([
    client.incentive.zoneConfig(),
    client.incentive.account()
  ])
  if (!isOk(config)) return config
  if (!isOk(account)) return account
  return ok({
    demo,
    monthFund: account.value.monthFund,
    agreementRequired: account.value.agreementRequired,
    notices: config.value.notices.map((n) => ({ text: n.text, url: toIncentiveLink(n.url) })),
    noticeIntervalSec: config.value.noticeIntervalSec,
    banners: config.value.banners
      .map((b) => ({ image: safeImageUrl(b.imageUrl), url: toIncentiveLink(b.jumpTarget) }))
      .filter((b) => b.image),
    tags: config.value.tags
  })
}

const toActivityCard = (a: IncentiveActivitySummary): IncentiveActivityCard => ({
  id: a.id,
  name: a.name,
  bannerUrl: safeImageUrl(a.bannerUrl),
  joined: a.joined,
  beginAt: a.beginAt,
  endAt: a.endAt,
  tags: a.tags,
  introduce: htmlToText(a.introduceHtml)
})

export function toActivityView(d: IncentiveActivityDetail): IncentiveActivityView {
  const {
    rewardHtml,
    conditionHtml,
    introduceHtml,
    introduceExHtml,
    noticeHtml,
    submitTipsHtml,
    ...rest
  } = d
  return {
    ...rest,
    reward: htmlToText(rewardHtml),
    condition: htmlToText(conditionHtml),
    introduce: htmlToText(introduceHtml),
    introduceEx: htmlToText(introduceExHtml),
    notice: htmlToText(noticeHtml),
    submitTips: htmlToText(submitTipsHtml)
  }
}

/** 专区首页；未登录时为 null。 */
export async function overview(gate: PlatformGate): Promise<Result<IncentiveOverview | null>> {
  const demo = await gate.demo()
  return demo === null ? ok(null) : gate.read((c) => loadOverview(c, demo))
}

type ActivityTag = Parameters<NemcClient['incentive']['activities']>[0]

export async function activities(
  client: NemcClient,
  { tag, start, span }: { tag: ActivityTag; start: number; span: number }
): Promise<Result<Page<IncentiveActivityCard>>> {
  return mapOk(await client.incentive.activities(tag, { start, span }), (result) => ({
    ...result,
    items: result.items.map(toActivityCard)
  }))
}

export async function activity(
  client: NemcClient,
  id: string
): Promise<Result<IncentiveActivityView>> {
  return mapOk(await client.incentive.activity(id), toActivityView)
}
