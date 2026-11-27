import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Result } from '@workbench/shared'
import type { ResourceStatus } from '../../../../../../shared/dto/resources'
import { useConfirm } from '../../../../composables/use-confirm'
import { useRequest } from '../../../../composables/use-request'
import { formatDateTimeMin } from '../../../../lib/date-format'

export interface OnlineTarget {
  readonly id: string
  readonly name: string
  readonly status: ResourceStatus
  readonly weakOffline: boolean
  readonly appointOnlineAt: number | null
}

interface OnlineFlowOptions {
  /** appointAt 为 undefined 时立即上架，为 null 时取消定时。 */
  act(target: OnlineTarget, appointAt?: number | null): Promise<Result<null>>
  reload(): void
}

/**
 * “上架 / 弱下架 / 已定时上架”按钮（整合包与个性化皮肤共用）：
 * 已过审时打开定时上架弹窗；已弱下架时直接恢复上架；定时中时确认后取消定时。
 */
export function useOnlineFlow(options: OnlineFlowOptions) {
  const { t } = useI18n()
  const { run } = useRequest()
  const confirm = useConfirm()
  const scheduling = ref<OnlineTarget | null>(null)
  const busy = ref(false)

  function label(target: OnlineTarget): string {
    if (target.status === 'appoint_online') return t('resources.common.scheduled')
    return t(target.weakOffline ? 'resources.common.weakOnline' : 'resources.common.online')
  }

  const scheduleTip = (target: OnlineTarget): string =>
    target.status === 'appoint_online'
      ? t('resources.common.scheduledAt', { time: formatDateTimeMin(target.appointOnlineAt) })
      : ''

  async function perform(target: OnlineTarget, appointAt: number | null | undefined, ok: string) {
    busy.value = true
    try {
      const done = await run(() => options.act(target, appointAt), ok)
      if (done !== undefined) options.reload()
      return done !== undefined
    } finally {
      busy.value = false
    }
  }

  async function start(target: OnlineTarget): Promise<void> {
    if (target.status === 'appoint_online') {
      const time = formatDateTimeMin(target.appointOnlineAt)
      const body = t('resources.common.cancelScheduleBody', { time })
      const title = t('resources.common.cancelScheduleTitle')
      if (await confirm({ content: body, title }))
        await perform(target, null, t('resources.common.done'))
      return
    }
    if (!target.weakOffline) return void (scheduling.value = target)
    const content = t('resources.common.weakOnlineConfirm', { name: target.name })
    if (await confirm({ content }))
      await perform(target, undefined, t('resources.common.weakOnlineDone'))
  }

  async function submit(at: number | null): Promise<void> {
    const target = scheduling.value
    if (!target) return
    const ok = t(at === null ? 'resources.common.onlineDone' : 'resources.common.scheduleDone')
    if (await perform(target, at ?? undefined, ok)) scheduling.value = null
  }

  return { scheduling, busy, label, scheduleTip, start, submit }
}
