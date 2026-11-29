import {
  promotionDisplayStatus,
  PROMOTION_SLOTS,
  type NemcClient,
  type Page,
  type PageQuery,
  type HotItemInput,
  type PromotionApplication,
  type PromotionApplicationInput,
  type PromotionMode,
  type PromotionPlatform,
  type SubmitOutcome
} from '@workbench/nemc-api'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type {
  PromotionApplicationView,
  PromotionOverview,
  UploadedImage
} from '../../../shared/dto/marketing'
import { htmlToText } from '../../infra/html-text'
import { safeImageUrl } from '../../infra/image-url'
import { checkFormRichHtml } from '../../infra/rich-html'
import { cleanRichHtml } from '../../infra/rich-html-clean'
import type { MarketingDeps, MarketingService } from './marketing.service'

const IMAGE_MAX_BYTES = 10 * 1024 * 1024

const text = (setting: Result<Readonly<Record<string, unknown>>>, key: string): string => {
  const value = isOk(setting) ? setting.value[key] : undefined
  return typeof value === 'string' ? value : ''
}

/** 推广位页面用到的配置：规则页地址、重复申请的确认文案、保证金不能缴纳的原因与首屏开放时间；缺失时降级为空。 */
async function configs(client: NemcClient) {
  const [tutorial, instruction, activity, screen] = await Promise.all([
    client.siteConfig.tutorialUrl(),
    client.siteConfig.setting('promotion_banner_instruction'),
    client.siteConfig.setting('activity_config'),
    client.siteConfig.setting('promotion_screen_setting')
  ])
  const opensAt = isOk(screen) ? Number(screen.value['open_timestamp']) : Number.NaN
  return {
    tutorialUrl: isOk(tutorial) ? tutorial.value : '',
    applyTip: text(instruction, 'apply_tip'),
    auctionCondition: text(activity, 'auction_condition'),
    popupOpensAt: Number.isFinite(opensAt) && opensAt > 0 ? opensAt * 1000 : null
  }
}

/** 推广位页面初始化需要的全部只读数据；配置项缺失时降级为空文案，不阻塞页面。 */
async function overview(client: NemcClient): Promise<Result<PromotionOverview>> {
  const [switches, positions, deposit, extra] = await Promise.all([
    client.promotion.switches(),
    client.promotion.positions(),
    client.promotion.deposit(),
    configs(client)
  ])
  if (!isOk(switches)) return switches
  if (!isOk(positions)) return positions
  if (!isOk(deposit)) return deposit
  return ok({
    slots: Object.values(PROMOTION_SLOTS),
    switches: switches.value,
    positions: positions.value,
    deposit: deposit.value,
    ...extra
  })
}

/** 网页端用富文本编辑器填写的几项：提交前按编辑器白名单校验，空字段与未填写的字段原样保留。 */
function checkRichFields<T extends object>(
  input: T,
  keys: readonly (keyof T & string)[]
): Result<T> {
  const out = { ...input } as Record<string, unknown>
  for (const key of keys) {
    const value = out[key]
    if (typeof value !== 'string' || value === '') continue
    const checked = checkFormRichHtml(value)
    if (!isOk(checked)) return checked
    out[key] = checked.value
  }
  return ok(out as T)
}

const richApplication = (input: PromotionApplicationInput) =>
  checkRichFields(input, ['activity', 'feature', 'update'])

const richHotItem = (input: HotItemInput) => checkRichFields(input, ['feature', 'update'])

/** 富文本校验不通过时不发请求。 */
function withRich<I, T>(checked: Result<I>, send: (input: I) => Promise<Result<T>>) {
  return isOk(checked) ? send(checked.value) : Promise.resolve(checked)
}

/** 申请的提交与修改：网页端用富文本编辑器填写的几项先按白名单校验。 */
interface PromotionWrites {
  submit(input: PromotionApplicationInput, confirmRepeat: boolean): Promise<Result<SubmitOutcome>>
  update(id: string, input: PromotionApplicationInput): Promise<Result<null>>
  switchToAuction(id: string, input: PromotionApplicationInput): Promise<Result<null>>
  submitHotItem(input: HotItemInput, confirmRepeat: boolean): Promise<Result<SubmitOutcome>>
  updateHotItem(id: string, input: HotItemInput): Promise<Result<null>>
}

function createWrites(m: MarketingService): PromotionWrites {
  return {
    submit: (input, confirmRepeat) =>
      withRich(richApplication(input), (i) =>
        m.write('promotionPositionApply', (c) => c.promotion.submit(i, confirmRepeat))
      ),
    update: (id, input) =>
      withRich(richApplication(input), (i) =>
        m.write('updateApplyRecord', (c) => c.promotion.update(id, i))
      ),
    switchToAuction: (id, input) =>
      withRich(richApplication(input), (i) =>
        m.write('postApplyToAuction', (c) => c.promotion.switchToAuction(id, i))
      ),
    submitHotItem: (input, confirmRepeat) =>
      withRich(richHotItem(input), (i) =>
        m.write('postHotItemApply', (c) => c.promotion.submitHotItem(i, confirmRepeat))
      ),
    updateHotItem: (id, input) =>
      withRich(richHotItem(input), (i) =>
        m.write('updateHotItemApply', (c) => c.promotion.updateHotItem(id, i))
      )
  }
}

/** 申请内容按编辑器白名单清洗后交给界面（富文本编辑与展示）。 */
const asView = (app: PromotionApplication, now: number): PromotionApplicationView => {
  return {
    ...app,
    activityHtml: cleanRichHtml(app.activityHtml),
    featureHtml: cleanRichHtml(app.featureHtml),
    updateHtml: cleanRichHtml(app.updateHtml),
    pushTitle: htmlToText(app.pushTitle),
    pushContent: htmlToText(app.pushContent),
    imageUrl: safeImageUrl(app.imageUrl),
    peImageUrl: safeImageUrl(app.peImageUrl),
    display: promotionDisplayStatus(app, now)
  }
}

interface ImageUpload {
  readonly bytes: Uint8Array
  readonly fileName: string
  readonly width: number
  readonly height: number
}

export interface PromotionPageService extends PromotionWrites {
  overview(): Promise<Result<PromotionOverview>>
  /** 上传界面裁剪好的轮播图：校验文件类型、大小与精确尺寸后上传。 */
  uploadImage(image: ImageUpload): Promise<Result<UploadedImage>>
  myApplications(
    platform: PromotionPlatform,
    mode: PromotionMode,
    page: PageQuery
  ): Promise<Result<Page<PromotionApplicationView>>>
  templates(platform: PromotionPlatform): Promise<Result<PromotionApplicationView[]>>
}

// 往期模板读取最近的申请记录条数
const TEMPLATE_SOURCE = 60

/** 每个作品只保留申请时间最晚的一条，按申请时间从新到旧。 */
export function latestPerItem(
  rows: readonly PromotionApplicationView[]
): PromotionApplicationView[] {
  const latest = new Map<string, PromotionApplicationView>()
  for (const row of rows) {
    const seen = latest.get(row.itemId)
    if (!seen || (row.appliedAt ?? 0) > (seen.appliedAt ?? 0)) latest.set(row.itemId, row)
  }
  return [...latest.values()].sort((a, b) => (b.appliedAt ?? 0) - (a.appliedAt ?? 0))
}

// PNG 与 JPEG 的文件头
function imageType(b: Uint8Array): 'image/png' | 'image/jpeg' | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png'
  return b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : null
}

export function createPromotionPageService(
  marketing: MarketingService,
  imageSize: MarketingDeps['imageSize']
): PromotionPageService {
  return {
    ...createWrites(marketing),
    overview: () => marketing.read(overview),
    async uploadImage(image) {
      if (image.bytes.byteLength > IMAGE_MAX_BYTES)
        return fail('invalid', '图片超过 10 MB', {
          code: 'file_too_large',
          params: { limit: '10 MB' }
        })
      const type = imageType(image.bytes)
      const actual = type ? imageSize(image.bytes) : null
      if (!actual || actual.width !== image.width || actual.height !== image.height) {
        return fail('invalid', '图片尺寸不符', { code: 'image_size' })
      }
      const blob = new Blob([image.bytes], { type: type ?? undefined })
      const uploaded = await marketing.write('getFilepick', (client) =>
        client.files.upload(blob, { fileType: 'image', secure: false, fileName: image.fileName })
      )
      if (!isOk(uploaded)) return uploaded
      const url = safeImageUrl(uploaded.value.url)
      // 地址不在允许显示的图片域名内时明确报错，避免界面静默显示为空
      return url
        ? ok({ url, fileName: image.fileName })
        : fail('unknown', '上传返回的图片地址无法预览', { code: 'image_url' })
    },
    myApplications: (platform, mode, page) =>
      marketing.read(async (client) => {
        const result = await client.promotion.myApplications(platform, mode, page)
        if (!isOk(result)) return result
        const now = Date.now()
        const items = result.value.items.map((a) => asView(a, now))
        return ok({ total: result.value.total, items })
      }),
    templates: (platform) =>
      marketing.read(async (client) => {
        const query = { start: 0, span: TEMPLATE_SOURCE }
        const result = await client.promotion.myApplications(platform, 'apply', query)
        if (!isOk(result)) return result
        const now = Date.now()
        const rows = result.value.items.filter((a) => a.itemId).map((a) => asView(a, now))
        return ok(latestPerItem(rows))
      })
  }
}
