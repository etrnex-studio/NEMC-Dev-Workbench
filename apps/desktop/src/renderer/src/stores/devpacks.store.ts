import { defineStore } from 'pinia'
import { computed, nextTick, ref, shallowRef, type Ref, type ShallowRef } from 'vue'
import { isOk, type Result } from '@workbench/shared'
import {
  isDevPackDownloadActive,
  resolveDevPackPendingUpdates,
  type DevPackPendingUpdate
} from '../../../shared/devpacks-updates'
import type {
  DevPackCleanupPreview,
  DevPackCleanupResult,
  DevPackDownloadProgress,
  DevPackDownloadStage,
  DevPacksOverview,
  DevPackTrack
} from '../../../shared/dto/devpacks'
import type { AppSettings } from '../../../shared/dto/settings'
import { subscribe } from '../ipc/client'
import { invoke } from '../ipc/invoke'
import { readStorageText, writeStorageText } from '../lib/web-storage'
import { useSettingsStore } from './settings.store'

const SKIPPED_KEY = 'nw.devpack-update-skipped'
const SKIPPED_BETA_KEY = 'nw.devpack-beta-update-skipped'

export const isDownloadStageActive = (stage: DevPackDownloadStage): boolean =>
  isDevPackDownloadActive(stage)

function settingsKeyOf(settings: AppSettings | null): string | null {
  if (!settings) return null
  const { devpackDownloadDir, devpacks } = settings
  return `${devpackDownloadDir ?? ''}|${devpacks.autoCheck}|${devpacks.betaCheck}|${devpacks.autoCleanup}|${devpacks.keepCount}`
}

function seedSizeMap(
  next: DevPacksOverview,
  prev: Readonly<Record<string, number>>
): Record<string, number> {
  const seeded: Record<string, number> = {}
  for (const v of next.versions) {
    if (v.sizeBytes !== null) seeded[v.path] = v.sizeBytes
    else if (prev[v.path] !== undefined) seeded[v.path] = prev[v.path] as number
  }
  return seeded
}

interface StoreRefs {
  overview: ShallowRef<DevPacksOverview | null>
  sizes: ShallowRef<Readonly<Record<string, number>>>
  activeDownload: ShallowRef<DevPackDownloadProgress | null>
  checkingUpdates: Ref<boolean>
  cleanupPreview: ShallowRef<DevPackCleanupPreview | null>
  isDownloading: Ref<boolean>
  skippedVersion: Ref<string | null>
  skippedBetaVersion: Ref<string | null>
  updatePromptOpen: Ref<boolean>
  promptTrack: Ref<DevPackTrack>
  promptTarget: ShallowRef<DevPackPendingUpdate | null>
  manualCheck: Ref<boolean>
}

function createStoreCore(refs: StoreRefs, getSettings: () => AppSettings | null) {
  let subscribed = false
  let inflightSizes: Promise<void> | null = null
  let lastSettingsKey: string | null = null

  async function requestSizes(): Promise<void> {
    if (inflightSizes) return inflightSizes
    inflightSizes = (async () => {
      const result = await invoke('devpacks:sizes', null)
      if (isOk(result)) refs.sizes.value = { ...refs.sizes.value, ...result.value }
    })().finally(() => {
      inflightSizes = null
    })
    return inflightSizes
  }

  async function refreshCleanupPreview(): Promise<Result<DevPackCleanupPreview>> {
    const result = await invoke('devpacks:preview-cleanup', null)
    if (isOk(result)) refs.cleanupPreview.value = result.value
    return result
  }

  function applyOverview(next: DevPacksOverview): void {
    refs.overview.value = next
    if (next.activeDownload !== null) refs.activeDownload.value = next.activeDownload
    refs.sizes.value = seedSizeMap(next, refs.sizes.value)
    if (next.supported && next.versions.length > 0) void requestSizes()
    if (next.supported && next.versions.some((v) => v.source === 'workbench')) {
      void refreshCleanupPreview()
    } else {
      refs.cleanupPreview.value = null
    }
  }

  async function refresh(): Promise<Result<DevPacksOverview>> {
    ensureSubscribed()
    const result = await invoke('devpacks:overview', null)
    if (isOk(result)) applyOverview(result.value)
    return result
  }

  function ensureSubscribed(): void {
    if (subscribed) return
    subscribed = true
    lastSettingsKey = settingsKeyOf(getSettings())
    subscribe('devpacks:download-progress', (p) => void (refs.activeDownload.value = p))
    subscribe(
      'devpacks:sizes-updated',
      (patch) => void (refs.sizes.value = { ...refs.sizes.value, ...patch })
    )
    subscribe('devpacks:changed', applyOverview)
    subscribe('settings:changed', (next) => {
      const key = settingsKeyOf(next)
      if (key !== null && key !== lastSettingsKey) {
        lastSettingsKey = key
        if (refs.overview.value !== null) void refresh()
      }
    })
    subscribe('testing:changed', () => {
      if (refs.overview.value !== null) void refresh()
    })
  }

  return { ensureSubscribed, applyOverview, refresh, refreshCleanupPreview }
}

function createPromptActions(refs: StoreRefs, getPending: () => readonly DevPackPendingUpdate[]) {
  const resolveTarget = (track?: DevPackTrack): DevPackPendingUpdate | null => {
    const list = getPending()
    return (track ? list.find((u) => u.track === track) : null) ?? list[0] ?? null
  }
  return {
    openUpdatePrompt(target?: DevPackTrack | DevPackPendingUpdate): void {
      const picked = target && typeof target === 'object' ? target : resolveTarget(target)
      if (picked) {
        refs.promptTrack.value = picked.track
        refs.promptTarget.value = picked
      } else if (typeof target === 'string') {
        refs.promptTrack.value = target
      }
      refs.updatePromptOpen.value = true
    },
    closeUpdatePrompt(): void {
      refs.updatePromptOpen.value = false
      refs.promptTarget.value = null
    },
    setPromptTrack(track: DevPackTrack): void {
      refs.promptTrack.value = track
      const matched = getPending().find((u) => u.track === track)
      if (matched) refs.promptTarget.value = matched
    },
    isVersionSkipped(track: DevPackTrack, version: string): boolean {
      return track === 'beta'
        ? refs.skippedBetaVersion.value === version
        : refs.skippedVersion.value === version
    },
    skipUpdateVersion(version: string, track: DevPackTrack = 'stable'): void {
      if (track === 'beta') {
        refs.skippedBetaVersion.value = version
        writeStorageText(SKIPPED_BETA_KEY, version)
      } else {
        refs.skippedVersion.value = version
        writeStorageText(SKIPPED_KEY, version)
      }
      refs.updatePromptOpen.value = false
      refs.promptTarget.value = null
    }
  }
}

function createStoreActions(
  refs: StoreRefs,
  core: ReturnType<typeof createStoreCore>,
  getPending: () => readonly DevPackPendingUpdate[]
) {
  const apply = async (call: Promise<Result<DevPacksOverview>>) => {
    core.ensureSubscribed()
    const result = await call
    if (isOk(result)) core.applyOverview(result.value)
    return result
  }
  return {
    set(next: DevPacksOverview): void {
      core.ensureSubscribed()
      core.applyOverview(next)
    },
    async checkUpdates(): Promise<Result<DevPacksOverview>> {
      core.ensureSubscribed()
      refs.checkingUpdates.value = true
      try {
        const res = await apply(invoke('devpacks:check-updates', null))
        if (isOk(res)) {
          refs.manualCheck.value = true
          await nextTick()
          refs.manualCheck.value = false
        }
        return res
      } finally {
        refs.checkingUpdates.value = false
      }
    },
    async startDownload(
      version: string,
      track: DevPackTrack
    ): Promise<Result<DevPackDownloadProgress>> {
      core.ensureSubscribed()
      const result = await invoke('devpacks:download', { version, track })
      if (isOk(result)) refs.activeDownload.value = result.value
      return result
    },
    cancelDownload: () => invoke('devpacks:cancel-download', null),
    dismissDownload(): void {
      if (!refs.isDownloading.value) refs.activeDownload.value = null
    },
    chooseDownloadDir: () => apply(invoke('devpacks:choose-download-dir', null)),
    resetDownloadDir: () => apply(invoke('devpacks:reset-download-dir', null)),
    openDownloadDir: () => invoke('devpacks:open-download-dir', null),
    launchVersion: (path: string) => invoke('devpacks:launch', { path }),
    ...createPromptActions(refs, getPending),
    async runCleanup(): Promise<Result<DevPackCleanupResult>> {
      core.ensureSubscribed()
      const result = await invoke('devpacks:cleanup', null)
      if (isOk(result)) void core.refresh()
      return result
    },
    deleteVersion: (path: string) => apply(invoke('devpacks:delete-version', { path }))
  }
}

/** 开发包全局状态：跨路由保留下载进度、阶段 2 体积映射与远端通道刷新状态。 */
export const useDevPacksStore = defineStore('devpacks', () => {
  const settingsStore = useSettingsStore()
  const overview = shallowRef<DevPacksOverview | null>(null)
  const sizes = shallowRef<Readonly<Record<string, number>>>({})
  const activeDownload = shallowRef<DevPackDownloadProgress | null>(null)
  const checkingUpdates = ref(false)
  const cleanupPreview = shallowRef<DevPackCleanupPreview | null>(null)
  const skippedVersion = ref<string | null>(readStorageText(SKIPPED_KEY))
  const skippedBetaVersion = ref<string | null>(readStorageText(SKIPPED_BETA_KEY))
  const updatePromptOpen = ref(false)
  const promptTrack = ref<DevPackTrack>('stable')
  const promptTarget = shallowRef<DevPackPendingUpdate | null>(null)
  const manualCheck = ref(false)

  const hint = computed(() => overview.value?.hint ?? null)
  const isDownloading = computed(
    () => activeDownload.value !== null && isDownloadStageActive(activeDownload.value.stage)
  )
  const pendingUpdates = computed<readonly DevPackPendingUpdate[]>(() => {
    const ov = overview.value
    if (!ov || !ov.supported) return []
    return resolveDevPackPendingUpdates({
      versions: ov.versions,
      officialLatest: ov.officialLatest,
      channels: ov.channels,
      activeDownload: activeDownload.value ?? ov.activeDownload,
      betaCheck: settingsStore.settings?.devpacks.betaCheck ?? true
    })
  })

  const refs: StoreRefs = {
    overview,
    sizes,
    activeDownload,
    checkingUpdates,
    cleanupPreview,
    isDownloading,
    skippedVersion,
    skippedBetaVersion,
    updatePromptOpen,
    promptTrack,
    promptTarget,
    manualCheck
  }
  const core = createStoreCore(refs, () => settingsStore.settings)
  const actions = createStoreActions(refs, core, () => pendingUpdates.value)

  return {
    ...refs,
    hint,
    pendingUpdates,
    ensureSubscribed: core.ensureSubscribed,
    refresh: core.refresh,
    refreshCleanupPreview: core.refreshCleanupPreview,
    ...actions
  }
})
