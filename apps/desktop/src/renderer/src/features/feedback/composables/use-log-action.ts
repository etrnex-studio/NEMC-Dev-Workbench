import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'
import { useRequest } from '../../../composables/use-request'
import { feedbackApi } from '../feedback-api'

/** 日志按钮：已打包时直接打开下载地址；否则让平台打包（写操作），打包中时提示并刷新列表。 */
export function useLogAction(reload: () => void) {
  const { t } = useI18n()
  const message = useMessage()
  const { run } = useRequest()

  async function openLog(row: { readonly id: string; readonly logUrl: string }): Promise<void> {
    if (row.logUrl) {
      void feedbackApi.openExternal(row.logUrl)
      return
    }
    const result = await run(() => feedbackApi.requestLog(row.id))
    if (!result) return
    if (result.url) void feedbackApi.openExternal(result.url)
    else message.info(t('community.feedback.logPacking'))
    reload()
  }

  return { openLog }
}
