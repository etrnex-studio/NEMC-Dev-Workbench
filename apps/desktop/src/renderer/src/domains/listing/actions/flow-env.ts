import type { Result } from '@workbench/shared'
import type {
  ListingContextView,
  ListingRowView,
  QueueCheck
} from '../../../../../shared/dto/listing'
import { fillTemplate } from '../listing-format'
import type { Confirm } from '../../../composables/use-confirm'
import type { DialogState } from './use-listing-dialogs'

/** 各动作流程共用的依赖：翻译、确认、请求与刷新。 */
export interface FlowEnv {
  readonly t: (key: string, values?: Record<string, unknown>) => string
  readonly confirm: Confirm
  readonly run: <T>(call: () => Promise<Result<T>>, success?: string) => Promise<T | undefined>
  readonly info: (text: string) => void
  readonly success: (text: string) => void
  readonly context: () => ListingContextView | null
  readonly dialogs: DialogState
  readonly refresh: () => void
  readonly refreshContext: () => void
  readonly openExternal: (url: string) => void
  readonly goEdit: (id: string) => void
  readonly goData: (id: string) => void
}

/** 平台要求先确认排队时弹出 queue_too_long_notify，确认后以 is_check_apply 重新提交。 */
export async function withQueue(
  env: FlowEnv,
  call: (confirmQueue: boolean) => Promise<Result<QueueCheck>>
): Promise<boolean> {
  const first = await env.run(() => call(false))
  if (!first) return false
  if (!first.needConfirm) return true
  const template = env.context()?.texts.queueTooLong
  const go = await env.confirm({
    title: env.t('listing.flows.queueTitle'),
    content: template
      ? fillTemplate(template, { queue_length: first.queueLength })
      : env.t('listing.flows.queueFallback', { n: first.queueLength })
  })
  if (!go) return false
  const second = await env.run(() => call(true))
  return second !== undefined && !second.needConfirm
}

/** 撤销审核与取消自测：在机审队列中时改用排队位置的提示。 */
export function cancelText(env: FlowEnv, row: ListingRowView, key: string): string {
  const template = env.context()?.texts.queueCancel
  if (row.queuePosition > 0 && template)
    return fillTemplate(template, { queue_position: row.queuePosition })
  return env.t(key, { name: row.name })
}
