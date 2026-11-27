import { useI18n } from 'vue-i18n'
import { useDialog } from 'naive-ui'

interface ConfirmOptions {
  readonly content: string
  /** 默认为“提示”。 */
  readonly title?: string
  /** 默认为“确定”。 */
  readonly positiveText?: string
  /** 只读提示用 info，会改变状态的动作用 warning（默认）。 */
  readonly tone?: 'warning' | 'info'
}

export type Confirm = (options: ConfirmOptions) => Promise<boolean>

/** 二次确认：点确认为 true；取消、关闭、点遮罩或按 Esc 为 false。 */
export function useConfirm(): Confirm {
  const dialog = useDialog()
  const { t } = useI18n()
  return (options) =>
    new Promise((resolve) => {
      const decline = (): void => resolve(false)
      dialog[options.tone ?? 'warning']({
        title: options.title ?? t('common.notice'),
        content: options.content,
        positiveText: options.positiveText ?? t('common.confirm'),
        negativeText: t('common.cancel'),
        onPositiveClick: () => resolve(true),
        onNegativeClick: decline,
        onClose: decline,
        onMaskClick: decline,
        // Naive UI 按 Esc 关闭时只回调 onEsc，不经过 onClose
        onEsc: decline
      })
    })
}
