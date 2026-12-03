import { isOk } from '@workbench/shared'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ProjectType, Result } from '@workbench/shared'
import type { ListingStatus, QueueCheck } from '../../../../../shared/dto/listing'
import { useRequest } from '../../../composables/use-request'
import { listingApi } from '../../../domains/listing/listing-api'
import {
  allowedFor,
  eligibilityOf,
  type BatchAction,
  type Eligibility,
  type PushKind
} from './eligibility'
import type { ComponentState } from './use-component-states'
import { useConfirm } from '../../../composables/use-confirm'

export { allowedFor, type BatchAction, type PushKind }

export type RowResult = { readonly state: 'done' } | { readonly state: 'failed'; message: string }

/** 组件能否执行某个动作：账号、类别与项目类型、状态依次判断（规则见 eligibility.ts）。 */
export function useEligibility(type: () => ProjectType | null) {
  const { t } = useI18n()
  return (state: ComponentState, allowed: readonly ListingStatus[]): Eligibility =>
    eligibilityOf(
      { mine: state.binding.mine, status: state.status, category: state.category },
      { allowed, type: type() },
      t
    )
}

const fill = (template: string, n: number): string =>
  template.replace(/\{\{queue_length\}\}/g, String(n))

/**
 * 对选中的组件逐个执行审核类动作：每个组件单独发请求（各自签发审批凭证），互不影响；
 * 平台要求确认机审排队时只问一次，确认后其余组件直接带上确认。
 */
export function usePlatformBatch() {
  const { t } = useI18n()
  const confirm = useConfirm()
  const { failureText } = useRequest()
  const running = ref(false)
  const results = ref<Readonly<Record<string, RowResult>>>({})

  const send = (action: BatchAction, id: string, confirmQueue: boolean) =>
    action === 'applyReview'
      ? listingApi.applyReview(id, { text: '', confirmQueue, conflict: null })
      : listingApi.selfTest(id, action === 'selfTestNoCheck', confirmQueue)

  async function queueConfirmed(queueLength: number): Promise<boolean> {
    const context = await listingApi.context()
    const template = isOk(context) ? context.value.texts.queueTooLong : ''
    return confirm({
      title: t('projects.platform.queueTitle'),
      content: template
        ? fill(template, queueLength)
        : t('projects.platform.queueFallback', { n: queueLength }),
      positiveText: t('projects.platform.continue')
    })
  }

  async function runOne(
    action: BatchAction,
    id: string,
    queue: { confirmed: boolean | null }
  ): Promise<RowResult> {
    let result: Result<QueueCheck> = await send(action, id, queue.confirmed === true)
    if (isOk(result) && result.value.needConfirm) {
      queue.confirmed ??= await queueConfirmed(result.value.queueLength)
      if (!queue.confirmed)
        return { state: 'failed', message: t('projects.platform.queueDeclined') }
      result = await send(action, id, true)
    }
    if (!isOk(result)) {
      return { state: 'failed', message: failureText(result) ?? t('errors.unknown') }
    }
    return result.value.needConfirm
      ? { state: 'failed', message: t('projects.platform.queueDeclined') }
      : { state: 'done' }
  }

  async function run(action: BatchAction, ids: readonly string[]): Promise<void> {
    running.value = true
    results.value = {}
    const queue = { confirmed: null as boolean | null }
    try {
      for (const id of ids) {
        const result = await runOne(action, id, queue)
        results.value = { ...results.value, [id]: result }
      }
    } finally {
      running.value = false
    }
  }

  return { running, results, run, reset: () => (results.value = {}) }
}
