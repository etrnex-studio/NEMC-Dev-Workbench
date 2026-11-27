import { computed, reactive, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'
import type {
  PromotionApplicationInput,
  PromotionApplicationView,
  PromotionContentCategory,
  PromotionContentItem,
  PromotionMode,
  PromotionPlatform,
  PromotionSlot
} from '../../../../../shared/dto/marketing'
import { richEmpty } from '../../../components/domain/rich/rich-length'
import { useConfirm } from '../../../composables/use-confirm'
import { useRequest } from '../../../composables/use-request'
import { promotionApi } from './promotion-api'

export interface ApplicationTarget {
  slot: PromotionSlot
  platform: PromotionPlatform
  mode: PromotionMode
  weekStart: number
  /** 近 3 周有申请记录：提交前先确认 apply_tip。 */
  recentlyApplied: boolean
  /** 修改已有申请，或把替补队列中的申请转为竞拍。 */
  editing?: { kind: 'update' | 'switch'; row: PromotionApplicationView }
}

/** 字数上限与网页端一致。 */
export const PUSH_TITLE_MAX = 15
export const PUSH_CONTENT_MAX = 50

function emptyForm() {
  return {
    category: null as PromotionContentCategory | null,
    itemId: '',
    itemName: '',
    activity: '',
    feature: '',
    update: '',
    extra: '',
    pushTitle: '',
    pushContent: '',
    imageUrl: '',
    imageName: '',
    bid: null as number | null
  }
}

export type Form = ReturnType<typeof emptyForm>

export function fromRow(row: PromotionApplicationView): Form {
  return {
    ...emptyForm(),
    category: row.itemCategory as PromotionContentCategory,
    itemId: row.itemId,
    itemName: row.itemName,
    activity: row.activityHtml,
    feature: row.featureHtml,
    update: row.updateHtml,
    extra: row.extra,
    pushTitle: row.pushTitle,
    pushContent: row.pushContent,
    imageUrl: row.imageUrl || row.peImageUrl,
    bid: row.bid
  }
}

/** 发烧平台没有活动、特色、更新三项，改填推送标题与推送内容。 */
export const isPush = (slot: PromotionSlot | undefined): boolean => slot?.key === 'fansPlatform'

function toInput(form: Form, target: ApplicationTarget): PromotionApplicationInput {
  const slot = target.slot
  const push = isPush(slot)
  return {
    positionId:
      (target.mode === 'auction' ? slot.auctionPositionId : undefined) ?? slot.applyPositionId,
    weekStart: target.weekStart,
    itemId: form.itemId,
    itemCategory: form.category ?? 'multi',
    imageUrl: form.imageUrl,
    ...(push
      ? { pushTitle: form.pushTitle.trim(), pushContent: form.pushContent.trim() }
      : { activity: form.activity, feature: form.feature, update: form.update }),
    extra: push ? '' : form.extra.trim(),
    specialPromotion: Boolean(slot.specialPromotion),
    ...(target.mode === 'auction' && form.bid !== null ? { bid: form.bid } : {})
  }
}

/** 第一步的校验，返回错误提示的文案键；通过时为 null。 */
function firstStepError(form: Form, slot: PromotionSlot): string | null {
  const empty = isPush(slot)
    ? [form.pushTitle, form.pushContent].some((v) => !v.trim())
    : [form.activity, form.feature, form.update].some(richEmpty)
  if (!form.category || empty) return 'marketing.promotion.form.incomplete'
  if (!form.itemId) return 'marketing.promotion.form.needItem'
  if (!form.imageUrl) return 'marketing.promotion.form.needImage'
  return null
}

/** 提交、修改或转竞拍；平台提示本周期已申请时，确认后带 confirmRepeat 重新提交。 */
function useSubmit(form: Form, applyTip: Ref<string>, onDone: () => void) {
  const { t } = useI18n()
  const message = useMessage()
  const { run } = useRequest()
  const confirm = useConfirm()

  async function send(target: ApplicationTarget, repeatConfirmed = false): Promise<boolean> {
    const data = toInput(form, target)
    const editing = target.editing
    if (editing) {
      const call = () =>
        editing.kind === 'update'
          ? promotionApi.update(editing.row.id, data)
          : promotionApi.switchToAuction(editing.row.id, data)
      if ((await run(call)) === undefined) return false
    } else {
      const outcome = await run(() => promotionApi.submit(data, repeatConfirmed))
      if (!outcome) return false
      if (outcome.repeatWarning)
        return (await confirm({ content: t('marketing.promotion.repeat') })) && send(target, true)
    }
    message.success(t('marketing.promotion.form.submitted'))
    onDone()
    return true
  }

  async function submit(target: ApplicationTarget): Promise<void> {
    if (target.recentlyApplied && !target.editing && applyTip.value) {
      const position = t(`marketing.promotion.platforms.${target.platform}`)
      const content = applyTip.value.replace(/{{position}}/g, position)
      if (!(await confirm({ content }))) return
    }
    await send(target)
  }

  return { submit }
}

/** 申请内容：按内容类型搜索已上架作品，被拒绝的作品不可选。 */
function useContentSearch(form: Form, target: Ref<ApplicationTarget | null>) {
  const { run } = useRequest()
  const items = ref<PromotionContentItem[]>([])
  const searching = ref(false)

  async function search(keyword: string): Promise<void> {
    const category = form.category
    if (!category) return
    searching.value = true
    const special = Boolean(target.value?.slot.specialPromotion)
    const query = { category, keyword, specialPromotion: special, start: 0, span: 10 }
    const page = await run(() => promotionApi.searchContent(query))
    searching.value = false
    items.value = page ? [...page.items] : []
  }

  function pickCategory(category: PromotionContentCategory): void {
    Object.assign(form, { category, itemId: '', itemName: '' })
    items.value = []
    void search('')
  }

  function pickItem(item: PromotionContentItem | undefined): void {
    if (!item || item.rejectReason) return
    Object.assign(form, { itemId: item.itemId, itemName: item.itemName })
  }

  return { items, searching, search, pickCategory, pickItem }
}

interface FormOptions {
  applyTip: Ref<string>
  bidRange: Ref<{ min: number; max: number } | null>
  onDone: () => void
}

/** 申请与竞拍表单：状态、两步校验与提交。 */
export function useApplicationForm(target: Ref<ApplicationTarget | null>, options: FormOptions) {
  const { t } = useI18n()
  const message = useMessage()
  const form = reactive(emptyForm())
  const content = useContentSearch(form, target)
  const submitting = ref(false)
  const { submit: send } = useSubmit(form, options.applyTip, options.onDone)

  const imageLabel = computed(() =>
    t(
      isPush(target.value?.slot)
        ? 'marketing.promotion.form.pushImage'
        : 'marketing.promotion.form.banner'
    )
  )

  function reset(): void {
    const t0 = target.value
    Object.assign(form, t0?.editing ? fromRow(t0.editing.row) : emptyForm())
    if (!form.category && t0?.slot.categories.length === 1)
      form.category = t0.slot.categories[0] ?? null
    content.items.value = []
    if (form.category) void content.search('')
  }

  /** 第一步通过校验时返回 true；错误以消息提示，与网页端一致。 */
  function checkFirst(): boolean {
    const slot = target.value?.slot
    const error = slot ? firstStepError(form, slot) : 'marketing.promotion.form.incomplete'
    if (error) message.error(t(error, { name: imageLabel.value }))
    return !error
  }

  function checkBid(): boolean {
    const range = options.bidRange.value
    const bid = form.bid
    const valid =
      bid !== null && Number.isInteger(bid) && (!range || (bid >= range.min && bid <= range.max))
    if (!valid && range) message.error(t('marketing.promotion.form.bidRange', range))
    return valid
  }

  async function submit(): Promise<void> {
    const t0 = target.value
    if (!t0 || !checkFirst() || (t0.mode === 'auction' && !checkBid())) return
    submitting.value = true
    try {
      await send(t0)
    } finally {
      submitting.value = false
    }
  }

  return { form, ...content, submitting, imageLabel, reset, checkFirst, submit }
}
