import type {
  CommunityExport,
  DevFeedbackInput,
  DevFeedbackHistoryEntry,
  DownloadedFile,
  SupportIssueCategory,
  MailDetail,
  NemcClient,
  Page,
  PlayerFeedback
} from '@workbench/nemc-api'
import { isOk, mapOk, ok, type Result } from '@workbench/shared'
import type {
  CommunityBadges,
  DevFeedbackForm,
  FaqCategoryView,
  FeedbackContext,
  FeedbackHistoryView,
  MailDetailView,
  RichSegment,
  RichText
} from '../../../../shared/dto/community'
import { DEV_FEEDBACK_TYPES } from '../../../../shared/dto/community'
import { htmlToText } from '../../../infra/html-text'
import { safeImageUrl } from '../../../infra/image-url'
import type { WebappContext } from '../webapp.context'

const ANCHOR = /<a\b[^>]*?href\s*=\s*["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi
// 链接先换成私用区字符包围的序号，转纯文本后再还原
const MARK = /(\d+)/
const BARE_URL = /(https?:\/\/[^\s<>"'，。；、）)】]+)/

const httpsOnly = (url: string): string | undefined =>
  /^https:\/\//i.test(url.trim()) ? url.trim() : undefined

/** 纯文本中的网址转成链接片段；只有 https 可以点击。 */
function urlSegments(text: string): RichSegment[] {
  return text
    .split(BARE_URL)
    .filter(Boolean)
    .map((part) => {
      const url = BARE_URL.test(part) ? httpsOnly(part) : undefined
      return url ? { text: part, url } : { text: part }
    })
}

function lineSegments(line: string, links: readonly RichSegment[]): RichSegment[] {
  return line
    .split(MARK)
    .flatMap((part, i) => (i % 2 === 1 ? [links[Number(part)] ?? { text: '' }] : urlSegments(part)))
    .filter((s) => s.text)
}

/** 平台 HTML 转成段落与链接；图片与样式丢弃（界面不渲染平台 HTML）。 */
export function toRichText(html: string): RichText {
  const links: RichSegment[] = []
  const marked = html.replace(ANCHOR, (_match, href: string, label: string) => {
    const text = htmlToText(label) || href
    const url = httpsOnly(href)
    links.push(url ? { text, url } : { text })
    return `${links.length - 1}`
  })
  return htmlToText(marked)
    .split('\n')
    .map((line) => lineSegments(line.trim(), links))
    .filter((segments) => segments.length > 0)
}

const HISTORY = '{history_communicate_url}'
const CONTINUE = '{continue_feedback_url}'

/** 反馈类邮件的两个占位符改为界面上的按钮（查看沟通记录、继续沟通）。 */
export function toMailDetailView(detail: MailDetail): MailDetailView {
  const html = detail.html.split(HISTORY).join('').split(CONTINUE).join('')
  const withFeedback = (marker: string) => detail.feedbackId !== '' && detail.html.includes(marker)
  return {
    body: toRichText(html),
    attachments: detail.attachments.filter((a) => httpsOnly(a.url)),
    feedbackId: detail.feedbackId,
    showHistory: withFeedback(HISTORY),
    showContinue: withFeedback(CONTINUE)
  }
}

const toFaqView = (categories: readonly SupportIssueCategory[]): FaqCategoryView[] =>
  categories.map((c) => ({
    id: c.id,
    name: htmlToText(c.name),
    questions: c.questions.map((q) => ({
      id: q.id,
      title: htmlToText(q.titleHtml),
      body: toRichText(q.contentHtml)
    }))
  }))

const toHistoryView = (entries: readonly DevFeedbackHistoryEntry[]): FeedbackHistoryView[] =>
  entries.map((e) => ({
    fromOfficial: e.fromOfficial,
    title: e.title,
    body: toRichText(e.contentHtml),
    createdAt: e.createdAt,
    attachments: e.attachments.filter((a) => httpsOnly(a.url))
  }))

/** 界面只显示平台 CDN 的图片；其余地址丢弃。 */
const withSafeImages = (page: Page<PlayerFeedback>): Page<PlayerFeedback> => ({
  total: page.total,
  items: page.items.map((r) => ({ ...r, images: r.images.map(safeImageUrl).filter(Boolean) }))
})

/** 服务器筛选读取失败时按不显示处理，不阻塞列表。 */
export async function feedbackContext(client: NemcClient): Promise<Result<FeedbackContext>> {
  const tech = await client.community.techServerVisible()
  return ok({ techServer: isOk(tech) && tech.value })
}

/** 未读数读取失败时整体失败；红点读取失败时按没有红点处理。 */
export async function badges(client: NemcClient): Promise<Result<CommunityBadges>> {
  const [unread, spots] = await Promise.all([
    client.community.unreadMailCount(),
    client.community.redSpots()
  ])
  if (!isOk(unread)) return unread
  const s = isOk(spots)
    ? spots.value
    : { creditPoint: false, reviewActivity: false, wishlistAnalysis: false }
  return ok({ unreadMail: unread.value, ...s })
}

/** 类型与功能类别由 key 换成平台原文。 */
function toDevFeedbackInput(form: DevFeedbackForm): DevFeedbackInput {
  const type = DEV_FEEDBACK_TYPES[form.type]
  const fn = type.functions.find((f) => f.key === form.functionKey)
  return { type: type.value, functionType: fn?.value ?? '', desc: form.desc, contact: form.contact }
}

type FeedbackQuery = Parameters<NemcClient['community']['feedbackList']>[0]

export async function feedbackList(
  client: NemcClient,
  query: FeedbackQuery
): Promise<Result<Page<PlayerFeedback>>> {
  return mapOk(await client.community.feedbackList(query), withSafeImages)
}

/** 日志文件只交出 https 地址。 */
export async function requestLog(client: NemcClient, id: string): Promise<Result<{ url: string }>> {
  return mapOk(await client.community.requestLog(id), (url) => ({
    url: /^https:\/\//i.test(url) ? url : ''
  }))
}

export async function mailDetail(client: NemcClient, id: string): Promise<Result<MailDetailView>> {
  return mapOk(await client.community.mailDetail(id), toMailDetailView)
}

export async function faq(client: NemcClient): Promise<Result<FaqCategoryView[]>> {
  return mapOk(await client.community.issues(), toFaqView)
}

export async function submitSupport(
  client: NemcClient,
  form: DevFeedbackForm
): Promise<Result<{ feedbackId: string }>> {
  const submitted = await client.community.submitDevFeedback(toDevFeedbackInput(form))
  return mapOk(submitted, (feedbackId) => ({ feedbackId }))
}

export async function supportHistory(
  client: NemcClient,
  feedbackId: string
): Promise<Result<FeedbackHistoryView[]>> {
  return mapOk(await client.community.feedbackHistory(feedbackId), toHistoryView)
}

const EXPORT_NAME: Readonly<Record<CommunityExport['kind'], string>> = {
  feedback: '玩家反馈',
  refund: '退款备注',
  comment: '评论'
}

/** 平台没有给出文件名时按内容类型补扩展名。 */
function exportName(kind: CommunityExport['kind'], file: DownloadedFile): string {
  if (file.fileName) return file.fileName
  const excel = /sheet|excel/i.test(file.contentType)
  return `${EXPORT_NAME[kind]}导出.${excel ? 'xlsx' : 'csv'}`
}

/** 导出列表并经系统对话框保存。 */
export async function exportList(
  { gate, deps }: WebappContext,
  request: CommunityExport
): Promise<Result<{ path: string }>> {
  const file = await gate.read((c) => c.community.exportList(request))
  if (!isOk(file)) return file
  return deps.dialogs.save(exportName(request.kind, file.value), file.value.bytes)
}
