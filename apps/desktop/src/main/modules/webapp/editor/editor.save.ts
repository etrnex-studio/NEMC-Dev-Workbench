import type {
  EditorConsts,
  EditorSaveInput,
  EditorUser,
  LobbyInput,
  MediaInput,
  NemcClient,
  ResourceInput
} from '@workbench/nemc-api'
import { fail, isOk, ok, type Failure, type Result } from '@workbench/shared'
import type {
  EditorFormInput,
  EditorSaveOutcome,
  EditorSaveRequest,
  MediaRef,
  ResourceRef
} from '../../../../shared/dto/editor'
import { acceptsPackage, packageRule } from '../../../../shared/editor-package'
import { checkRichHtml, richImages } from '../../../infra/rich-html'
import type { UploadLookup } from './editor.uploads'

const expired = () => fail('invalid', '上传结果已失效，请重新上传', { code: 'upload_expired' })

class UploadExpired extends Error {}

/** 解析表单中的上传 ID；凭证不在本次运行的缓存里时整体失败。 */
function mediaResolver(uploads: UploadLookup) {
  return (ref: MediaRef): MediaInput => {
    if (ref === null || ref.kind === 'keep') return ref
    const stored = uploads.get(ref.uploadId)
    if (!stored) throw new UploadExpired()
    return { kind: 'upload', voucher: stored.voucher, size: stored.size }
  }
}

/** 富文本里允许的图片：原文中已有的，或本次运行中上传的。 */
export function imageAllowance(uploads: UploadLookup, originals: readonly string[]) {
  const kept = new Set(originals)
  return (src: string): boolean => kept.has(src) || uploads.ownsUrl(src)
}

function resource(r: ResourceRef, uploads: UploadLookup): ResourceInput {
  if (r.kind === 'keep') return r
  const stored = uploads.get(r.uploadId)
  if (!stored) throw new UploadExpired()
  return { kind: 'upload', voucher: stored.voucher, name: stored.name, addVersion: r.addVersion }
}

/** 联机大厅专属项：成就配置包与底图的上传 ID 换成凭证。 */
function lobby(
  form: EditorFormInput,
  uploads: UploadLookup,
  media: (ref: MediaRef) => MediaInput
): LobbyInput | null {
  const l = form.lobby
  if (!l) return null
  const a = l.achievement
  return {
    ...l,
    achievement: a ? { config: resource(a.config, uploads), background: media(a.background) } : a
  }
}

function chargeType(form: EditorFormInput, user: EditorUser, consts: EditorConsts): string {
  if (form.variant === 'new') return 'worlds'
  const types = user.official
    ? consts.chargeTypes
    : consts.chargeTypes.filter((t) => t !== 'gift packs')
  return types[0] ?? 'worlds'
}

interface Context {
  readonly uploads: UploadLookup
  readonly user: EditorUser
  readonly consts: EditorConsts
  /** 原详情中的插图地址；富文本里只允许这些与本次上传的图片。 */
  readonly infoImages: readonly string[]
}

class RichRejected extends Error {
  constructor(readonly failure: Failure) {
    super(failure.message)
  }
}

function html(source: string, allow: (src: string) => boolean): string {
  const result = checkRichHtml(source, allow)
  if (!isOk(result)) throw new RichRejected(result)
  return result.value
}

/** 界面表单 → nemc-api 的保存输入：上传 ID 换成凭证，段落块换成 HTML。 */
export function toSaveInput(form: EditorFormInput, c: Context): Result<EditorSaveInput> {
  const media = mediaResolver(c.uploads)
  const uploaded = imageAllowance(c.uploads, [])
  try {
    const { proof, info, guides, channels, banner, video, lobby: _, ...rest } = form
    return ok({
      ...rest,
      chargeType: chargeType(form, c.user, c.consts),
      permissions: { dlc: c.user.canSetDlc, aiCommands: c.user.canSetAiCommands },
      proof: media(proof),
      infoHtml: info === null ? null : html(info, imageAllowance(c.uploads, c.infoImages)),
      guides: guides.map((g) => ({
        tempId: g.tempId,
        title: g.title,
        contentHtml: html(g.html, uploaded)
      })),
      resources: form.resources.map((r) => resource(r, c.uploads)),
      lobby: lobby(form, c.uploads, media),
      channels: Object.fromEntries(Object.entries(channels).map(([id, ref]) => [id, media(ref)])),
      banner: media(banner),
      video: video ? { video: media(video.video), cover: media(video.cover) } : null
    })
  } catch (error) {
    if (error instanceof UploadExpired) return expired()
    if (error instanceof RichRejected) return error.failure
    throw error
  }
}

/** 读取保存所需的账号、常量与原详情插图；富文本里有图片时才回读原详情。 */
async function saveContext(
  client: NemcClient,
  uploads: UploadLookup,
  request: EditorSaveRequest
): Promise<Result<Context>> {
  const keepsImages = request.form.info?.includes('<img') ?? false
  const [user, consts, detail] = await Promise.all([
    client.editor.user(),
    client.editor.consts(),
    request.itemId && keepsImages ? client.editor.detail(request.itemId) : null
  ])
  if (!isOk(user)) return user
  if (!isOk(consts)) return consts
  if (detail && !isOk(detail)) return detail
  const infoImages = detail ? richImages(detail.value.infoHtml) : []
  return ok({ uploads, user: user.value, consts: consts.value, infoImages })
}

/** 只读预检保存：校验上传凭证、资源包扩展名与富文本白名单，不实际写入平台。 */
export async function preflightSaveItem(
  client: NemcClient,
  uploads: UploadLookup,
  request: EditorSaveRequest
): Promise<Result<null>> {
  const context = await saveContext(client, uploads, request)
  if (!isOk(context)) return context
  const input = toSaveInput(request.form, context.value)
  if (!isOk(input)) return input
  const first = request.form.resources[0]
  if (first?.kind === 'upload') {
    const stored = uploads.get(first.uploadId)
    if (!stored) return expired()
    const rule = packageRule(context.value.consts, {
      priType: request.form.priType,
      subType: request.form.subType,
      lobbySync: request.form.lobby?.sync === true
    })
    if (!rule.visible) {
      return fail('invalid', '这个资源类别不上传资源包', { code: 'package_not_used' })
    }
    if (!acceptsPackage(rule, stored.name)) {
      const list = rule.extensions.join('、')
      return fail('invalid', `上传格式应为：${list}`, { code: 'file_type', params: { list } })
    }
  }
  return ok(null)
}

/** 保存或为提交审核而保存；新建时平台报错但其实已建好的，按名称找回。 */
export async function saveItem(
  client: NemcClient,
  uploads: UploadLookup,
  request: EditorSaveRequest
): Promise<Result<EditorSaveOutcome>> {
  const context = await saveContext(client, uploads, request)
  if (!isOk(context)) return context
  const input = toSaveInput(request.form, context.value)
  if (!isOk(input)) return input
  const saved = await client.editor.save(request.itemId, input.value, request.checkApply)
  if (isOk(saved) || request.itemId) return saved
  return (await recoverCreated(client, input.value.name, Date.now())) ?? saved
}

// 只认这段时间内创建的同名组件，避免把以前的组件当成这次新建的
const RECOVER_WINDOW_MS = 10 * 60_000

/**
 * 新建保存返回失败时，平台可能已经建好了组件（见平台安全规则 §5）：按名称回读列表，
 * 找到刚创建的同名组件就按保存成功处理，避免用户再点一次得到“已有重名模组”。
 */
async function recoverCreated(
  client: NemcClient,
  name: string,
  now: number
): Promise<Result<EditorSaveOutcome> | null> {
  const query = { start: 0, span: 10, keyword: name, statuses: [], types: [], playPlan: null }
  const page = await client.listing.list({ ...query, sort: null })
  if (!isOk(page)) return null
  const created = page.value.items.find(
    (row) => row.name === name && row.createdAt !== null && now - row.createdAt < RECOVER_WINDOW_MS
  )
  return created ? ok({ itemId: created.id, needCheckApply: false, queueLength: 0 }) : null
}
