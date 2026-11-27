import { ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'
import type { ResourcesContextView } from '../../../../../../shared/dto/resources'
import { useConfirm } from '../../../../composables/use-confirm'
import { useRequest } from '../../../../composables/use-request'
import { fillTemplate } from '../../../../domains/listing/listing-format'
import { comboApi } from '../resources-api'

/** 上架后 72 小时内提审算重复提审。 */
const REPEAT_REVIEW_WINDOW = 72 * 3_600_000

export interface ReviewTarget {
  readonly id: string
  readonly name: string
  readonly onlineAt: number | null
}

/**
 * 整合包提审（列表与编辑页共用）：上架后 72 小时内先确认“重复提审”，再打开提审弹窗；
 * 平台提示排队过长时确认后以 is_check_apply=true 重发。
 */
export function useApplyReview(context: Ref<ResourcesContextView | null>, onDone: () => void) {
  const { t } = useI18n()
  const message = useMessage()
  const { run } = useRequest()
  const confirm = useConfirm()
  const target = ref<ReviewTarget | null>(null)
  const busy = ref(false)

  async function start(row: ReviewTarget): Promise<void> {
    const repeat =
      context.value?.user.unlimitReviewLimit === true &&
      row.onlineAt !== null &&
      Date.now() - row.onlineAt < REPEAT_REVIEW_WINDOW
    if (repeat && !(await confirm({ content: t('resources.common.repeatReview') }))) return
    target.value = row
  }

  async function send(id: string, text: string): Promise<boolean> {
    const first = await run(() => comboApi.applyReview(id, text, false))
    if (!first) return false
    if (!first.needConfirm) return true
    const queue = { queue_length: first.queueLength }
    const notice = fillTemplate(context.value?.queueTooLong ?? '', queue)
    const content = notice || t('resources.common.queueFallback', { n: first.queueLength })
    if (!(await confirm({ content, title: t('resources.common.queueTitle') }))) return false
    return (await run(() => comboApi.applyReview(id, text, true))) !== undefined
  }

  async function submit(text: string): Promise<void> {
    const current = target.value
    if (!current) return
    busy.value = true
    try {
      if (!(await send(current.id, text))) return
      message.success(t('resources.common.reviewSubmitted'))
      target.value = null
      onDone()
    } finally {
      busy.value = false
    }
  }

  return { target, busy, start, submit }
}
