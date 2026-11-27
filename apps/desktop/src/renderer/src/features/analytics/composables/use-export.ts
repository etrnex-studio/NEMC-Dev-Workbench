import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'
import type { AnalyticsExportRequest } from '../../../../../shared/dto/analytics'
import { useRequest } from '../../../composables/use-request'
import { analyticsApi } from '../analytics-api'

/** 导出数据：主进程按当前条件取数并保存为 CSV；取消保存不提示。 */
export function useExport() {
  const { t } = useI18n()
  const message = useMessage()
  const { run } = useRequest()
  const exporting = ref(false)

  async function exportCsv(request: AnalyticsExportRequest): Promise<void> {
    exporting.value = true
    try {
      const saved = await run(() => analyticsApi.exportCsv(request))
      if (saved) message.success(t('analytics.common.exported', { path: saved.path }))
    } finally {
      exporting.value = false
    }
  }

  return { exporting, exportCsv }
}
