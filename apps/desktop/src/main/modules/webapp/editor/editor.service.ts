import type { EditorDetail, EditorSettings, NemcClient } from '@workbench/nemc-api'
import { isOk, mapOk, ok, type Result } from '@workbench/shared'
import type {
  EditorContextView,
  EditorItemView,
  EditorTexts,
  GuideView,
  MediaView
} from '../../../../shared/dto/editor'
import { htmlToText } from '../../../infra/html-text'
import { safeImageUrl } from '../../../infra/image-url'
import { checkRichHtml, richImages } from '../../../infra/rich-html'
import { cleanRichHtml } from '../../../infra/rich-html-clean'
import type { PlatformGate } from '../webapp.context'
import { imageAllowance } from './editor.save'
import type { UploadLookup } from './editor.uploads'

const pad = (n: number) => String(n).padStart(2, '0')

function formatTime(ms: number | null): string {
  if (ms === null) return ''
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** 只取状态类文案；平台的填写说明与规则说明不在工作台显示。 */
function texts(s: EditorSettings): EditorTexts {
  return { queueTooLong: htmlToText(s.queueTooLongNotify) }
}

function modVersion(s: EditorSettings): EditorContextView['modVersion'] {
  const notification = s.modVersionNotification
    .replace(/{{release_version}}/g, s.modVersionRelease)
    .replace(/{{release_timestamp}}/g, formatTime(s.modVersionReleaseAt))
    .replace(/{{submit_allow_timestamp}}/g, formatTime(s.modVersionSubmitAllowAt))
  return {
    defaultVersion: s.modVersionDefault,
    releaseVersion: s.modVersionRelease,
    releaseAt: s.modVersionReleaseAt,
    notification: htmlToText(notification)
  }
}

/** 编辑页上下文：账号开关与 mc_consts 必须成功；标签库、联动与运营配置失败时降级为空。 */
// 标签库与官方联动是可选内容：超过这个时间按读取失败处理，不让编辑页一直等待
const OPTIONAL_WAIT_MS = 8000

async function optional<T>(call: Promise<Result<T>>): Promise<Result<T> | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), OPTIONAL_WAIT_MS)
  })
  try {
    return await Promise.race([call, timeout])
  } finally {
    clearTimeout(timer)
  }
}

export async function loadContext(gate: PlatformGate): Promise<Result<EditorContextView>> {
  const demo = (await gate.demo()) === true
  return gate.read((client) => editorContext(client, demo))
}

async function editorContext(
  client: NemcClient,
  demo: boolean
): Promise<Result<EditorContextView>> {
  const [user, consts, settings, tags, joint, achievement] = await Promise.all([
    client.editor.user(),
    client.editor.consts(),
    client.editor.settings(),
    optional(client.editor.tagLibrary()),
    optional(client.editor.jointActivities()),
    optional(client.editor.achievementPermission())
  ])
  if (!isOk(user)) return user
  if (!isOk(consts)) return consts
  if (!isOk(settings)) return settings
  const s = settings.value
  return ok({
    demo,
    user: user.value,
    consts: consts.value,
    texts: texts(s),
    priceRankSwitch: s.priceRankSwitch,
    priceRanks: s.priceRanks,
    emeraldOpen: s.emeraldOpen,
    collectionSwitch: s.collectionSwitch,
    modApiOptions: s.modApiOptions,
    modVersion: modVersion(s),
    tagLibrary: tags && isOk(tags) ? tags.value : [],
    joint: joint && isOk(joint) ? joint.value.map(({ instructionHtml: _, ...rest }) => rest) : [],
    achievementPermission: achievement !== null && isOk(achievement) && achievement.value
  })
}

const media = (url: string): MediaView => ({ present: url !== '', url: safeImageUrl(url) })

/** 详情 → 表单视图：富文本按编辑器白名单清洗后交给界面，图片只保留可以显示的地址。 */
function toItemView(detail: EditorDetail): EditorItemView {
  const { infoHtml, proofUrl, channels, videoUrl, videoCoverUrl, bannerUrl, lobby, ...rest } =
    detail
  const { achievementBackgroundUrl, ...lobbyRest } = lobby
  return {
    ...rest,
    info: cleanRichHtml(infoHtml),
    proof: media(proofUrl),
    channels: channels.map((c) => ({ id: c.id, media: media(c.url) })),
    // 视频不在界面预览，只表示已有文件
    video: { present: videoUrl !== '', url: '' },
    cover: media(videoCoverUrl),
    banner: media(bannerUrl),
    lobby: { ...lobbyRest, achievementBackground: media(achievementBackgroundUrl) }
  }
}

export async function itemView(client: NemcClient, id: string): Promise<Result<EditorItemView>> {
  return mapOk(await client.editor.detail(id), toItemView)
}

/** 攻略正文按编辑器白名单清洗后交给界面。 */
export async function guideView(
  client: NemcClient,
  target: { itemId: string; guideId: string }
): Promise<Result<GuideView>> {
  return mapOk(await client.editor.guide(target.itemId, target.guideId), (g) => ({
    title: g.title,
    html: cleanRichHtml(g.contentHtml)
  }))
}

interface GuideSave {
  readonly itemId: string
  readonly guideId: string | null
  readonly title: string
  readonly html: string
}

/** 保存攻略：正文按白名单校验，插图只能是原有的图片或本次运行中上传的图片。 */
export async function saveGuide(
  client: NemcClient,
  uploads: UploadLookup,
  input: GuideSave
): Promise<Result<{ guideId: string }>> {
  const { itemId, guideId, title } = input
  const original = guideId ? await client.editor.guide(itemId, guideId) : null
  if (original && !isOk(original)) return original
  const images = original ? richImages(original.value.contentHtml) : []
  const html = checkRichHtml(input.html, imageAllowance(uploads, images))
  if (!isOk(html)) return html
  return client.editor.saveGuide(itemId, { id: guideId, title, contentHtml: html.value })
}
