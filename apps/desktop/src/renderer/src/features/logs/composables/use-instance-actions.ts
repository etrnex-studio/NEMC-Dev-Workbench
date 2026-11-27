import { ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDialog, useMessage } from 'naive-ui'
import type { LogSourceView } from '../../../../../shared/dto/logs'
import type { TestReloadKind, TestReloadOutcome } from '../../../../../shared/dto/testing'
import { useRequest } from '../../../composables/use-request'
import { logsApi } from '../logs-api'

/** 逐个重载资源包文件的结果（见主进程 testing.reload）。 */
interface AssetOutcome {
  readonly reloaded?: number
  readonly failed?: readonly string[]
  readonly error?: string
}

function assetOutcome(detail: string): AssetOutcome | null {
  try {
    const value: unknown = JSON.parse(detail)
    return typeof value === 'object' && value !== null ? (value as AssetOutcome) : null
  } catch {
    return null
  }
}

/** 性能监测的方式：native 打开性能分析窗口；tracy 用 Tracy Profiler 实时连接游戏。 */
export type PerfKind = 'native' | 'tracy'

/** 运行中实例的操作：动态重载（重载资源后跟踪重新进入存档）、停止、打开性能分析。 */
export function useInstanceActions(source: Ref<LogSourceView | null>) {
  const { t } = useI18n()
  const { run } = useRequest()
  const message = useMessage()
  const dialog = useDialog()
  const busy = ref<TestReloadKind | 'stop' | null>(null)

  const failed = (detail: string): void =>
    void dialog.error({
      title: t('logs.reloadFailed'),
      content: detail || '-',
      class: 'nw-log-dialog'
    })

  function report(kind: TestReloadKind, outcome: TestReloadOutcome): void {
    if (!outcome.ok) return failed(outcome.detail)
    if (kind === 'scripts' || kind === 'resources')
      return void message.success(t(`logs.reloaded.${kind}`))
    const asset = assetOutcome(outcome.detail)
    if (!asset) return void message.info(outcome.detail)
    if (asset.error || asset.failed?.length) return failed(outcome.detail)
    message.success(t(`logs.reloaded.${kind}`, { n: asset.reloaded ?? 0 }))
  }

  async function reload(kind: TestReloadKind): Promise<void> {
    if (!source.value) return
    busy.value = kind
    try {
      const outcome = await run(() => logsApi.reload(source.value?.saveId ?? '', kind))
      if (outcome) report(kind, outcome)
    } finally {
      busy.value = null
    }
  }

  async function stop(): Promise<void> {
    if (!source.value) return
    busy.value = 'stop'
    try {
      await run(() => logsApi.stop(source.value?.saveId ?? ''), t('logs.stopped'))
    } finally {
      busy.value = null
    }
  }

  watch(
    () => source.value?.reentering,
    (now, before) => {
      if (before && !now && source.value?.state === 'ready') message.success(t('logs.reentered'))
    }
  )

  return {
    busy,
    reload,
    stop,
    async perf(kind: PerfKind): Promise<void> {
      const id = source.value?.id ?? ''
      if (kind === 'native') return void run(() => logsApi.openPerf(id))
      const live = await run(() => logsApi.tracyLive(id))
      if (live)
        message.success(live.port ? t('logs.tracyLive', { port: live.port }) : t('logs.tracyPick'))
    }
  }
}
