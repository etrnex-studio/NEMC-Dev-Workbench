import { randomUUID } from 'node:crypto'
import { uploadVoucher, type UploadVoucher } from '@workbench/nemc-api'
import { fail, isOk, mapOk, ok, type Result } from '@workbench/shared'
import type {
  DiscountGroupView,
  DiscountView,
  Page,
  ReviewActivityItem,
  ReviewActivityView,
  ReviewJoinRequest,
  ReviewModuleView,
  UploadRef
} from '../../../shared/dto/marketing'
import {
  imageMagicMime,
  parseImageHeader,
  probeMp4,
  videoProblem
} from '../../../shared/media-probe'
import type { FileDialogs } from '../../infra/file-dialogs'
import { htmlToText } from '../../infra/html-text'
import { safeImageUrl } from '../../infra/image-url'
import { checkFormRichHtml } from '../../infra/rich-html'
import type { MarketingService } from './marketing.service'

const MB = 1024 * 1024
const UPLOAD_RULES = {
  image: { extensions: ['png', 'jpg', 'jpeg'], maxBytes: 10 * MB, title: 'promoImage' },
  video: { extensions: ['mp4'], maxBytes: 50 * MB, title: 'promoVideo' }
} as const
// 凭证只在本次运行中有效，数量有上限，避免无限增长
const MAX_UPLOADS = 30

interface StoredUpload {
  readonly voucher: UploadVoucher
  readonly size: number
  readonly kind: 'image' | 'video'
}

export interface ActivitiesPageService {
  discount(): Promise<Result<DiscountView>>
  /** 折扣活动某一分组的可报名资源与已报名资源，一次往返。 */
  discountGroup(activityId: string, moduleId: string): Promise<Result<DiscountGroupView>>
  reviewList(start: number, span: number): Promise<Result<Page<ReviewActivityItem>>>
  /** 审核活动某一模块的可参加资源与已提交资源，一次往返。 */
  reviewModule(activityId: string, moduleId: string): Promise<Result<ReviewModuleView>>
  reviewDetail(id: string): Promise<Result<ReviewActivityView>>
  /** 上传宣传图或视频；带签名的凭证留在主进程，只把引用交给界面。 */
  upload(kind: 'image' | 'video'): Promise<Result<UploadRef>>
  /** 校验内存中的宣传图或视频字节并上传。 */
  uploadData(input: {
    readonly kind: 'image' | 'video'
    readonly bytes: Uint8Array
    readonly fileName: string
  }): Promise<Result<UploadRef>>
  join(request: ReviewJoinRequest): Promise<Result<null>>
}

function resolveUploads(
  store: Map<string, StoredUpload>,
  request: ReviewJoinRequest
): Result<{ images: UploadVoucher[]; video: { voucher: UploadVoucher; size: number } | null }> {
  const images = request.imageIds.map((id) => store.get(id))
  const video = request.videoId ? store.get(request.videoId) : null
  if (
    images.some((i) => i?.kind !== 'image') ||
    video === undefined ||
    (video && video.kind !== 'video')
  ) {
    return fail('invalid', '上传结果已失效，请重新上传', { code: 'upload_expired' })
  }
  return ok({
    images: images.flatMap((i) => (i ? [i.voucher] : [])),
    video: video ? { voucher: video.voucher, size: video.size } : null
  })
}

type Reads = Pick<ActivitiesPageService, 'discount' | 'reviewList' | 'reviewDetail'>
type Groups = Pick<ActivitiesPageService, 'discountGroup' | 'reviewModule'>
type Writes = Pick<ActivitiesPageService, 'upload' | 'uploadData' | 'join'>

/** 两项都成功才返回；任一失败时返回先失败的一项。 */
function both<C, J>(
  candidates: Result<C>,
  joined: Result<J>
): Result<{ candidates: C; joined: J }> {
  if (!isOk(candidates)) return candidates
  return mapOk(joined, (j) => ({ candidates: candidates.value, joined: j }))
}

function createGroups(marketing: MarketingService): Groups {
  return {
    discountGroup: (activityId, moduleId) =>
      marketing.read(async (c) => {
        const [candidates, joined] = await Promise.all([
          c.activities.discountCandidates(activityId, moduleId),
          c.activities.discountJoined(moduleId)
        ])
        return both(candidates, joined)
      }),
    reviewModule: (activityId, moduleId) =>
      marketing.read(async (c) => {
        const [candidates, joined] = await Promise.all([
          c.activities.reviewCandidates(activityId, moduleId),
          c.activities.reviewJoined(activityId, moduleId)
        ])
        return both(candidates, joined)
      })
  }
}

function createReads(marketing: MarketingService): Reads {
  return {
    discount: () =>
      marketing.read(async (client): Promise<Result<DiscountView>> => {
        const [activity, types] = await Promise.all([
          client.activities.currentDiscount(),
          client.siteConfig.peItemTypes()
        ])
        if (!isOk(activity)) return activity
        const itemTypes = isOk(types) ? types.value : {}
        if (!activity.value) return ok({ activity: null, itemTypes })
        const { instructionHtml, partitions, ...rest } = activity.value
        const view = {
          ...rest,
          instruction: htmlToText(instructionHtml),
          partitions: partitions.map((p) => ({
            id: p.id,
            name: p.name,
            rule: htmlToText(p.ruleHtml)
          }))
        }
        return ok({ activity: view, itemTypes })
      }),
    reviewList: (start, span) =>
      marketing.read(async (client) => {
        const page = await client.activities.reviewActivities({ start, span })
        if (!isOk(page)) return page
        const items = page.value.items.map(({ instructionHtml, bannerUrl, ...rest }) => ({
          ...rest,
          bannerUrl: safeImageUrl(bannerUrl),
          instruction: htmlToText(instructionHtml)
        }))
        return ok({ total: page.value.total, items })
      }),
    reviewDetail: (id) =>
      marketing.read(async (client) => {
        const detail = await client.activities.reviewActivity(id)
        if (!isOk(detail)) return detail
        const { descriptionHtml, modules, ...rest } = detail.value
        return ok({
          ...rest,
          description: htmlToText(descriptionHtml),
          modules: modules.map((m) => ({
            id: m.id,
            name: m.name,
            description: htmlToText(m.descriptionHtml)
          }))
        })
      })
  }
}

const MIME: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  mp4: 'video/mp4'
}
const mimeOf = (name: string): string => MIME[name.split('.').pop()?.toLowerCase() ?? ''] ?? ''

function validateImageBytes(bytes: Uint8Array, fileName: string): Result<string> {
  if (bytes.byteLength > 10 * MB) {
    return fail('invalid', '图片超过 10 MB', {
      code: 'file_too_large',
      params: { limit: '10 MB' }
    })
  }
  const expectedMime = mimeOf(fileName)
  if (expectedMime !== 'image/png' && expectedMime !== 'image/jpeg') {
    return fail('invalid', '只支持 png、jpg、jpeg 图片', { code: 'image_type' })
  }
  const mime = imageMagicMime(bytes)
  if (mime !== expectedMime)
    return fail('invalid', '只支持 png、jpg、jpeg 图片', { code: 'image_type' })
  if (!parseImageHeader(bytes)) return fail('invalid', '图片格式不支持', { code: 'bad_image' })
  return ok(mime)
}

function validateVideoBytes(bytes: Uint8Array, fileName: string): Result<string> {
  if (bytes.byteLength > 50 * MB) {
    return fail('invalid', '视频超过 50 MB', {
      code: 'file_too_large',
      params: { limit: '50 MB' }
    })
  }
  if (mimeOf(fileName) !== 'video/mp4') {
    return fail('invalid', '视频文件扩展名必须为 .mp4', {
      code: 'media_video_invalid',
      params: { reason: '扩展名必须为 .mp4' }
    })
  }
  const problem = videoProblem(probeMp4(bytes))
  if (problem === 'codec')
    return fail('invalid', '视频需为 H.264 编码的 mp4', { code: 'video_codec' })
  if (problem === 'ratio') return fail('invalid', '视频画面需为 16:9', { code: 'video_ratio' })
  if (problem === 'duration') {
    return fail('invalid', '视频时长不能超过 90 秒', {
      code: 'media_video_invalid',
      params: { reason: '时长超过 90 秒' }
    })
  }
  if (problem === 'read') {
    return fail('invalid', '无法读取 MP4 视频文件', {
      code: 'media_video_invalid',
      params: { reason: '无法解析 MP4 盒头' }
    })
  }
  return ok('video/mp4')
}

async function storeUploadedFile(
  marketing: MarketingService,
  uploads: Map<string, StoredUpload>,
  file: {
    readonly kind: 'image' | 'video'
    readonly bytes: Uint8Array
    readonly name: string
    readonly mime: string
  }
): Promise<Result<UploadRef>> {
  const uploaded = await marketing.write('getFilepick', (client) =>
    client.files.upload(new Blob([file.bytes], { type: file.mime }), {
      fileType: file.kind,
      secure: false,
      fileName: file.name
    })
  )
  if (!isOk(uploaded)) return uploaded
  if (!uploaded.value.signature) {
    return fail('unknown', '上传结果缺少签名', { code: 'no_signature' })
  }
  const uploadId = randomUUID()
  if (uploads.size >= MAX_UPLOADS) uploads.delete(uploads.keys().next().value ?? '')
  uploads.set(uploadId, {
    voucher: uploadVoucher(uploaded.value, file.kind),
    size: uploaded.value.size,
    kind: file.kind
  })
  const previewUrl = file.kind === 'image' ? safeImageUrl(uploaded.value.url) : ''
  return ok({
    uploadId,
    fileName: file.name,
    size: file.bytes.byteLength,
    previewUrl
  })
}

function createWrites(marketing: MarketingService, dialogs: FileDialogs): Writes {
  const uploads = new Map<string, StoredUpload>()
  return {
    async upload(kind) {
      const picked = await dialogs.pick(UPLOAD_RULES[kind])
      if (!isOk(picked)) return picked
      return storeUploadedFile(marketing, uploads, {
        kind,
        bytes: picked.value.bytes,
        name: picked.value.name,
        mime: mimeOf(picked.value.name)
      })
    },
    async uploadData(input) {
      const mime =
        input.kind === 'image'
          ? validateImageBytes(input.bytes, input.fileName)
          : validateVideoBytes(input.bytes, input.fileName)
      if (!isOk(mime)) return mime
      return storeUploadedFile(marketing, uploads, {
        kind: input.kind,
        bytes: input.bytes,
        name: input.fileName,
        mime: mime.value
      })
    },
    async join(request) {
      const resolved = resolveUploads(uploads, request)
      if (!isOk(resolved)) return resolved
      const intro = checkFormRichHtml(request.introHtml)
      if (!isOk(intro)) return intro
      const input = { itemId: request.itemId, introHtml: intro.value, ...resolved.value }
      return marketing.write('applyReviewActivity', (client) =>
        client.activities.joinReview(request.activityId, request.moduleId, input)
      )
    }
  }
}

export function createActivitiesPageService(
  marketing: MarketingService,
  dialogs: FileDialogs
): ActivitiesPageService {
  return {
    ...createReads(marketing),
    ...createGroups(marketing),
    ...createWrites(marketing, dialogs)
  }
}
