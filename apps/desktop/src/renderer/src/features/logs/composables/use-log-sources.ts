import { computed, onBeforeUnmount, ref } from 'vue'
import { useRoute } from 'vue-router'
import type { LogSourceView } from '../../../../../shared/dto/logs'
import { useRequest } from '../../../composables/use-request'
import { subscribe } from '../../../ipc/client'
import { logsApi } from '../logs-api'

/**
 * 日志来源：运行中与已结束的实例、打开的历史日志。主进程在变化时推送完整列表；
 * 主窗口请求切换时推送 logs:focus。默认选中地址里指定的来源，否则选最新的一个。
 */
export function useLogSources() {
  const { run } = useRequest()
  const route = useRoute()
  const sources = ref<readonly LogSourceView[]>([])
  const selectedId = ref<string | null>(
    typeof route.query['source'] === 'string' ? route.query['source'] : null
  )

  const selected = computed(() => sources.value.find((s) => s.id === selectedId.value) ?? null)

  function accept(list: readonly LogSourceView[]): void {
    sources.value = list
    if (!list.some((s) => s.id === selectedId.value)) {
      selectedId.value = [...list].sort((a, b) => b.startedAt - a.startedAt)[0]?.id ?? null
    }
  }

  const offList = subscribe('logs:sources-changed', accept)
  const offFocus = subscribe('logs:focus', ({ sourceId }) => void (selectedId.value = sourceId))
  onBeforeUnmount(() => {
    offList()
    offFocus()
  })

  async function load(): Promise<void> {
    accept((await run(logsApi.sources)) ?? [])
  }

  async function dismiss(id: string): Promise<void> {
    await run(() => logsApi.dismiss(id))
  }

  return { sources, selectedId, selected, load, dismiss }
}
