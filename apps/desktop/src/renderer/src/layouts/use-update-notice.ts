import { h, onMounted, watch, type VNode } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton, NSpace, useMessage, useNotification } from 'naive-ui'
import { useRequest } from '../composables/use-request'
import { useUpdaterStore } from '../stores/updater.store'

/** 已经提示过的版本，每个版本只提示一次。 */
const NOTIFIED_KEY = 'nw.update-notified'

function notifiedVersion(): string | null {
  try {
    return localStorage.getItem(NOTIFIED_KEY)
  } catch {
    // 存储不可用时当作没提示过：最多多提示一次
    return null
  }
}

function rememberNotified(version: string): void {
  try {
    localStorage.setItem(NOTIFIED_KEY, version)
  } catch {
    // 记不住只会在下次启动时再提示一次
  }
}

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
 * 全局的更新提示（主窗口右下角）：启动后的自动检查发现新版本时提示一次，下载完成后提示重启安装。
 * 用户自己点了“检查更新”或正在看“关于”页时不提示；提示不自动消失，可以关闭。
 */
export function useUpdateNotice(): void {
  const store = useUpdaterStore()
  const notification = useNotification()
  const message = useMessage()
  const route = useRoute()
  const router = useRouter()
  const { t } = useI18n()
  const { run, failureText } = useRequest()

  const onAbout = () => route.name === 'settings' && route.query['tab'] === 'about'
  const openAbout = () => void router.push({ name: 'settings', query: { tab: 'about' } })
  const notify = (title: string, content: string, actions: readonly NoticeAction[]) => {
    const notice = notification.create({ title, content })
    notice.action = renderActions(actions, () => notice.destroy())
  }

  async function download(): Promise<void> {
    const status = await run(store.download)
    const text = status?.state === 'error' ? failureText({ message: '', code: status.code }) : null
    if (text) message.warning(text)
  }

  function announceAvailable(version: string): void {
    rememberNotified(version)
    if (onAbout()) return
    notify(
      t('settings.updates.notice.availableTitle', { version }),
      t('settings.updates.notice.availableBody'),
      [
        [t('settings.updates.notice.details'), openAbout, false],
        [t('settings.updates.download'), () => void download(), true]
      ]
    )
  }

  function announceDownloaded(version: string): void {
    if (onAbout()) return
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
      if (next?.state === 'available' && !store.manual && notifiedVersion() !== next.version)
        announceAvailable(next.version)
      if (next?.state === 'downloaded' && previous?.state === 'downloading')
        announceDownloaded(next.version)
    }
  )
  onMounted(() => void store.load())
}
