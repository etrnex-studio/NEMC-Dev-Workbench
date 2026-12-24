import { watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useNotification } from 'naive-ui'
import {
  resolveDevPackPendingUpdates,
  type DevPackPendingUpdate
} from '../../../shared/devpacks-updates'
import type { DevPackDownloadProgress, DevPacksOverview } from '../../../shared/dto/devpacks'
import { useRequest } from '../composables/use-request'
import { isDownloadStageActive, useDevPacksStore } from '../stores/devpacks.store'
import { useUpdaterStore } from '../stores/updater.store'
import { showActionNotice } from './notice-actions'

/** 返回当前待提示下载的官方推荐正式版；本机已完整安装、高于推荐版或正在下载时返回 null。 */
export function pendingOfficialUpdate(
  overview: DevPacksOverview | null,
  activeDownload: DevPackDownloadProgress | null
): string | null {
  if (!overview || !overview.supported) return null
  const pending = resolveDevPackPendingUpdates({
    versions: overview.versions,
    officialLatest: overview.officialLatest,
    channels: overview.channels,
    activeDownload: activeDownload ?? overview.activeDownload,
    betaCheck: false
  })
  return pending.find((u) => u.track === 'stable')?.version ?? null
}

function resolveLaunchPath(
  overview: DevPacksOverview | null,
  progress: DevPackDownloadProgress
): string {
  const norm = progress.targetDir.toLowerCase()
  const matched = overview?.versions.find((v) => v.path.toLowerCase() === norm)
  return matched?.path ?? progress.targetDir
}

interface DoneNoticeDeps {
  readonly store: ReturnType<typeof useDevPacksStore>
  readonly notification: ReturnType<typeof useNotification>
  readonly router: ReturnType<typeof useRouter>
  readonly t: ReturnType<typeof useI18n>['t']
  readonly run: ReturnType<typeof useRequest>['run']
  readonly onDevPacksPage: () => boolean
}

function announceDownloaded(deps: DoneNoticeDeps, progress: DevPackDownloadProgress): void {
  if (deps.store.updatePromptOpen || deps.onDevPacksPage()) return
  const launchPath = resolveLaunchPath(deps.store.overview, progress)
  showActionNotice(deps.notification, {
    title: deps.t('devpacks.updateNotice.downloadedTitle', { version: progress.version }),
    content: deps.t('devpacks.updateNotice.downloadedBody', {
      filesTotal: progress.filesTotal,
      reusedFiles: progress.reusedFiles,
      downloadedFiles: progress.downloadedFiles
    }),
    actions: [
      [
        deps.t('devpacks.updateNotice.goToDevpacks'),
        () => void deps.router.push({ name: 'devpacks' }),
        false
      ],
      [
        deps.t('devpacks.updateNotice.launchNow'),
        () =>
          void deps.run(
            () => deps.store.launchVersion(launchPath),
            deps.t('devpacks.messages.launched', { version: progress.version })
          ),
        true
      ]
    ]
  })
}

const promptKey = (item: DevPackPendingUpdate): string => `${item.track}:${item.version}`

function pickCandidate(
  store: ReturnType<typeof useDevPacksStore>,
  autoPrompted: ReadonlySet<string>,
  manual: boolean
): DevPackPendingUpdate | null {
  for (const item of store.pendingUpdates) {
    if (manual) return item
    if (!store.isVersionSkipped(item.track, item.version) && !autoPrompted.has(promptKey(item))) {
      return item
    }
  }
  return null
}

/**
 * 全局的开发包更新提示：按轨道检测新的正式版与测试版，在主界面弹出更新窗口
 * （已跳过的版本在自动检查时不重复弹出，且不与应用更新日志弹窗叠层）；
 * 后台下载完成后，若弹窗已关闭且用户不在开发包页，则在右下角通知。
 */
export function useDevPackUpdateNotice(): void {
  const store = useDevPacksStore()
  const updater = useUpdaterStore()
  const notification = useNotification()
  const route = useRoute()
  const router = useRouter()
  const { t } = useI18n()
  const { run } = useRequest()
  const autoPrompted = new Set<string>()
  let deferred: { item: DevPackPendingUpdate; manual: boolean } | null = null

  const onDevPacksPage = (): boolean => route.name === 'devpacks'
  const doneDeps: DoneNoticeDeps = { store, notification, router, t, run, onDevPacksPage }

  function tryOpenPrompt(item: DevPackPendingUpdate, manual: boolean): void {
    if (onDevPacksPage() || store.updatePromptOpen) return
    const key = promptKey(item)
    if (!manual && (store.isVersionSkipped(item.track, item.version) || autoPrompted.has(key))) {
      return
    }
    if (updater.changelogOpen) {
      deferred = { item, manual }
      return
    }
    deferred = null
    if (!manual) autoPrompted.add(key)
    store.openUpdatePrompt(item)
  }

  watch(
    () => [store.pendingUpdates, store.manualCheck] as const,
    ([, manual]) => {
      const target = pickCandidate(store, autoPrompted, manual)
      if (!target) return void (deferred = null)
      tryOpenPrompt(target, manual)
    },
    { immediate: true }
  )

  watch(
    () => updater.changelogOpen,
    (open) => {
      if (open || !deferred) return
      const pending = deferred
      deferred = null
      const stillPending = store.pendingUpdates.find(
        (u) => u.track === pending.item.track && u.version === pending.item.version
      )
      if (stillPending) tryOpenPrompt(stillPending, pending.manual)
    }
  )

  watch(
    () => store.activeDownload,
    (next, previous) => {
      if (next?.stage === 'done' && previous && isDownloadStageActive(previous.stage)) {
        announceDownloaded(doneDeps, next)
      }
    }
  )
}
