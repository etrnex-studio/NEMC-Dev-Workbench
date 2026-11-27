import { onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { DownloadProgress } from '../../../../../shared/dto/download'
import type { TracyStatus } from '../../../../../shared/dto/tracy'
import { useRequest } from '../../../composables/use-request'
import { subscribe } from '../../../ipc/client'
import { toolsApi } from '../tools-api'

/** Tracy Profiler：读取状态、下载锁定版本、手动指定或恢复使用下载的版本，以及启动。 */
export function useTracy() {
  const { run } = useRequest()
  const { t } = useI18n()
  const status = ref<TracyStatus | null>(null)
  const downloading = ref(false)
  const progress = ref<DownloadProgress | null>(null)
  const off = subscribe('tracy:download-progress', (p) => (progress.value = p))
  onBeforeUnmount(off)

  const apply = async (call: () => ReturnType<typeof toolsApi.tracyStatus>, done?: string) => {
    status.value = (await run(call, done)) ?? status.value
  }

  async function download(): Promise<void> {
    downloading.value = true
    progress.value = null
    try {
      await apply(toolsApi.tracyDownload, t('settings.tracy.downloaded'))
    } finally {
      downloading.value = false
      progress.value = null
    }
  }

  return {
    status,
    downloading,
    progress,
    load: () => apply(toolsApi.tracyStatus),
    choose: () => apply(toolsApi.tracyChoose),
    reset: () => apply(toolsApi.tracyReset),
    download,
    openFolder: () => void run(toolsApi.tracyOpenFolder),
    open: () => void run(toolsApi.tracyOpen)
  }
}
