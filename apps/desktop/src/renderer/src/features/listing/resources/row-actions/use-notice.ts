import { useI18n } from 'vue-i18n'
import { useDialog } from 'naive-ui'

/** 只读提示（例如审核意见），只有一个确定按钮。 */
export function useNotice(): (content: string, title?: string) => void {
  const dialog = useDialog()
  const { t } = useI18n()
  return (content, title) =>
    void dialog.info({
      title: title ?? t('common.notice'),
      content,
      positiveText: t('common.confirm')
    })
}
