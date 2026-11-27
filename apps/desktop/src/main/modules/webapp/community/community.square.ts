import type { NemcClient, SquareBanner, SquareVisibility } from '@workbench/nemc-api'
import { isOk, ok, type Result } from '@workbench/shared'
import type {
  NewsView,
  SquareBannerView,
  SquareLink,
  SquareTarget,
  SquareView
} from '../../../../shared/dto/community'
import { htmlToText } from '../../../infra/html-text'
import { safeImageUrl } from '../../../infra/image-url'

type Setting = Result<Readonly<Record<string, unknown>>>

/** 网页端自身的域名（含测试域）：链接按 # 之后的路径在站内跳转。 */
const WEBAPP_HOST = /(^|\.)webapp\.163\.com$/i

function isWebapp(url: string): boolean {
  try {
    return WEBAPP_HOST.test(new URL(url).hostname)
  } catch {
    return false
  }
}

/** 按网页端规则解析跳转目标（docs/internal/platform/features/feedback-messages.md §7.2）。 */
export function toTarget(raw: string): SquareTarget {
  const value = raw.trim()
  if (!value) return { kind: 'none' }
  const activity = /module_activity=([^&#]+)/.exec(value)
  if (activity?.[1]) return { kind: 'activity', activityId: decodeURIComponent(activity[1]) }
  const external = /^https?:\/\//i.test(value) && !isWebapp(value)
  if (external) return /^https:/i.test(value) ? { kind: 'external', url: value } : { kind: 'none' }
  const hash = value.indexOf('#')
  return { kind: 'internal', path: hash >= 0 ? value.slice(hash + 1) : value }
}

const banners = (list: readonly SquareBanner[]): SquareBannerView[] =>
  list
    .map((b) => ({ image: safeImageUrl(b.image), target: toTarget(b.target) }))
    .filter((b) => b.image)

const raw = (setting: Setting, key: string): string => {
  const value = isOk(setting) ? setting.value[key] : undefined
  return typeof value === 'string' ? value : ''
}

/** 部分配置项是 JSON 字符串 {desc, link}。 */
function jsonLink(setting: Setting, key: string): SquareLink | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw(setting, key))
  } catch {
    return null
  }
  const record = typeof parsed === 'object' && parsed !== null ? parsed : {}
  const desc = 'desc' in record && typeof record.desc === 'string' ? record.desc : ''
  const link = 'link' in record && typeof record.link === 'string' ? record.link : ''
  return desc ? { text: htmlToText(desc), target: toTarget(link) } : null
}

const FALLBACK: SquareVisibility = { square: true, dataAggregation: false, dataAnalysis: true }

async function visibility(client: NemcClient): Promise<SquareVisibility> {
  const result = await client.community.squareVisibility()
  return isOk(result) ? result.value : FALLBACK
}

/** 轮播读取失败时整体失败；最新数据读取失败时为空。平台的说明文案与社媒入口不在工作台显示。 */
export async function squareView(client: NemcClient): Promise<Result<SquareView>> {
  const [show, content] = await Promise.all([visibility(client), client.community.squareContent()])
  if (!isOk(content)) return content
  const analysis = show.dataAggregation ? await client.community.squareAnalysis() : null
  return ok({
    visible: show.square,
    dataAnalysisVisible: show.dataAnalysis,
    banners: banners(content.value.banners),
    analysis: analysis && isOk(analysis) ? analysis.value : null
  })
}

/** 网页端规则：count 不足 5 不显示；data_aggregation_show 为真时去掉下标 3、4 两项。 */
export async function newsView(client: NemcClient): Promise<Result<NewsView>> {
  const [news, show, instruction] = await Promise.all([
    client.community.squareNews(),
    visibility(client),
    client.siteConfig.setting('square_instruction')
  ])
  if (!isOk(news)) return news
  const shown = news.value.total >= 5 ? news.value.items : []
  const items = show.dataAggregation ? shown.filter((_, i) => i !== 3 && i !== 4) : shown
  return ok({
    items: items.map((n) => ({ text: n.title, target: toTarget(n.link) })),
    more: jsonLink(instruction, 'moreNews')
  })
}
