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
type Writes = Pick<ActivitiesPageService, 'upload' | 'join'>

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

function createWrites(marketing: MarketingService, dialogs: FileDialogs): Writes {
  const uploads = new Map<string, StoredUpload>()
  return {
    async upload(kind) {
      const picked = await dialogs.pick(UPLOAD_RULES[kind])
      if (!isOk(picked)) return picked
      const uploaded = await marketing.write('getFilepick', (client) =>
        client.files.upload(new Blob([picked.value.bytes], { type: mimeOf(picked.value.name) }), {
          fileType: kind,
          secure: false,
          fileName: picked.value.name
        })
      )
      if (!isOk(uploaded)) return uploaded
      if (!uploaded.value.signature)
        return fail('unknown', '上传结果缺少签名', { code: 'no_signature' })
      const uploadId = randomUUID()
      if (uploads.size >= MAX_UPLOADS) uploads.delete(uploads.keys().next().value ?? '')
      uploads.set(uploadId, {
        voucher: uploadVoucher(uploaded.value, kind),
        size: uploaded.value.size,
        kind
      })
      const previewUrl = kind === 'image' ? safeImageUrl(uploaded.value.url) : ''
      return ok({
        uploadId,
        fileName: picked.value.name,
        size: picked.value.bytes.byteLength,
        previewUrl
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
