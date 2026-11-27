import { PLATFORM_LOGIN_URL, type NemcClient } from '@workbench/nemc-api'
import { isOk, mapOk, ok, type Result } from '@workbench/shared'
import type {
  ComboCoreInfoView,
  ComboDetailView,
  ComboFormInput
} from '../../../../../shared/dto/resources'
import { htmlToText } from '../../../../infra/html-text'
import { safeImageUrl } from '../../../../infra/image-url'
import { checkFormRichHtml } from '../../../../infra/rich-html'
import { cleanRichHtml } from '../../../../infra/rich-html-clean'
import type { EditorUploads, UploadLookup } from '../../editor/editor.uploads'
import type { WebappContext } from '../../webapp.context'

type ComboDetail = Awaited<ReturnType<NemcClient['resources']['combo']['detail']>>
type ComboInput = Parameters<NemcClient['resources']['combo']['update']>[1]

// 网页端邀请链接 = 编辑页地址 + ?inviteToken=，工作台没有网页地址，按网页端路由拼出
const WEBAPP_ORIGIN = new URL(PLATFORM_LOGIN_URL).origin

function toComboView(result: ComboDetail): Result<ComboDetailView> {
  if (!isOk(result)) return result
  const { infoHtml, union, ...detail } = result.value
  return ok({
    ...detail,
    infoHtml: cleanRichHtml(infoHtml),
    images: detail.images.map((i) => ({ ...i, url: safeImageUrl(i.url) })),
    video: detail.video && { ...detail.video, coverUrl: safeImageUrl(detail.video.coverUrl) },
    union: union && {
      ...union,
      members: union.members.map((m) => ({ ...m, avatarUrl: safeImageUrl(m.avatarUrl) })),
      inviteLink: `${WEBAPP_ORIGIN}/#/work/pe_combo/edit/${encodeURIComponent(detail.id)}?inviteToken=${encodeURIComponent(union.shareToken)}`
    }
  })
}

/** 详情按白名单校验；本次上传的图片与视频按地址换上凭证，原有的保留地址。 */
export function toComboInput(
  form: ComboFormInput,
  voucherFor: UploadLookup['voucherFor']
): Result<ComboInput> {
  const info = checkFormRichHtml(form.infoHtml)
  if (!isOk(info)) return info
  const { video } = form
  return ok({
    ...form,
    infoHtml: info.value,
    images: form.images.map((i) => ({ ...i, voucher: voucherFor(i.url) })),
    video: video && {
      ...video,
      videoVoucher: voucherFor(video.url),
      coverVoucher: voucherFor(video.coverUrl)
    }
  })
}

export interface ComboPageService {
  detail(id: string, inviteToken?: string): Promise<Result<ComboDetailView>>
  /** 审核意见转成纯文本。 */
  feedback(id: string): Promise<Result<string>>
  /** 核心模组的介绍按白名单清洗，图片只保留可以显示的地址。 */
  coreInfo(itemId: string): Promise<Result<ComboCoreInfoView>>
  create(input: ComboFormInput): Promise<Result<{ id: string }>>
  update(id: string, input: ComboFormInput): Promise<Result<null>>
}

export function createComboPageService(
  { gate }: WebappContext,
  uploads: EditorUploads
): ComboPageService {
  return {
    detail: async (id, token) =>
      toComboView(await gate.read((c) => c.resources.combo.detail(id, token))),
    feedback: async (id) =>
      mapOk(await gate.read((c) => c.resources.combo.feedback(id)), htmlToText),
    coreInfo: async (itemId) =>
      mapOk(await gate.read((c) => c.resources.combo.coreModInfo(itemId)), (info) => ({
        infoHtml: cleanRichHtml(info.infoHtml),
        images: info.images.map((i) => ({ ...i, url: safeImageUrl(i.url) }))
      })),
    create: async (input) => {
      const combo = toComboInput(input, (await uploads.current()).voucherFor)
      if (!isOk(combo)) return combo
      return gate.write('createCombine', (c) => c.resources.combo.create(combo.value))
    },
    update: async (id, input) => {
      const combo = toComboInput(input, (await uploads.current()).voucherFor)
      if (!isOk(combo)) return combo
      return gate.write('updateCombine', (c) => c.resources.combo.update(id, combo.value))
    }
  }
}
