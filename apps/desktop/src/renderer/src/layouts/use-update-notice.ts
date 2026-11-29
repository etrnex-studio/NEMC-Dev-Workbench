import { h, onMounted, watch, type VNode } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton, NSpace, useNotification } from 'naive-ui'
import { useRequest } from '../composables/use-request'
import { useUpdaterStore } from '../stores/updater.store'

/** 提示里的按钮：[文字, 点击后做什么, 是否主按钮]；点任一按钮都先关闭这条提示。 */
type NoticeAction = readonly [string, () => void, boolean]

const renderActions = (items: readonly NoticeAction[], close: () => void) => (): VNode =>
  h(NSpace, { size: 8, justify: 'end' }, () =>
    items.map(([label, act, primary]) =>
      h(
        NButton,
        {
          size: 'small',
          type: primary ? 'primary' : 'default',
          onClick: () => {
            close()
            act()
          }
        },
        () => label
      )
    )
  )

/**
 * 全局的更新提示：检查到新版本时直接在主界面弹出更新日志窗口（已跳过的版本在自动检查时不重复弹出）；
 * 后台下载完成后，若更新日志窗口已关闭则在右下角通知重启安装。
 */
export function useUpdateNotice(): void {
  const store = useUpdaterStore()
  const notification = useNotification()
  const route = useRoute()
  const { t } = useI18n()
  const { run } = useRequest()
  let autoPrompted: string | null = null

  const onAbout = () => route.name === 'settings' && route.query['tab'] === 'about'
  const notify = (title: string, content: string, actions: readonly NoticeAction[]) => {
    const notice = notification.create({ title, content })
    notice.action = renderActions(actions, () => notice.destroy())
  }

  function announceDownloaded(version: string): void {
    if (store.changelogOpen || onAbout()) return
    notify(
      t('settings.updates.notice.downloadedTitle', { version }),
      t('settings.updates.notice.downloadedBody'),
      [
        [t('settings.updates.notice.later'), () => undefined, false],
        [t('settings.updates.restart'), () => void run(store.install), true]
      ]
    )
  }

  watch(
    () => store.status,
    (next, previous) => {
      if (next?.state === 'available' && previous?.state !== 'available') {
        if (store.manual) {
          store.openChangelog()
        } else if (store.skippedVersion !== next.version && autoPrompted !== next.version) {
          autoPrompted = next.version
          store.openChangelog()
        }
      }
      if (next?.state === 'downloaded' && previous?.state === 'downloading') {
        announceDownloaded(next.version)
      }
    }
  )
  onMounted(() => void store.load())
}
