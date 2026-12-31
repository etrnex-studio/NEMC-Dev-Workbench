import { onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { isOk } from '@workbench/shared'
import type { DownloadProgress } from '../../../../../shared/dto/download'
import type { McdkStatus } from '../../../../../shared/dto/mcdk'
import type { StorageCleanable, StorageOverview } from '../../../../../shared/dto/storage'
import { useRequest } from '../../../composables/use-request'
import { subscribe } from '../../../ipc/client'
import { toolsApi } from '../tools-api'

/** MCDK：进入页面时读取状态；重新检测（含扫描常见位置）、手动指定、恢复自动查找与下载最新版。 */
export function useMcdk() {
  const { run } = useRequest()
  const { t } = useI18n()
  const status = ref<McdkStatus | null>(null)
  const busy = ref<'detect' | 'download' | null>(null)
  const progress = ref<DownloadProgress | null>(null)
  let alive = true
  let requestSeq = 0
  const off = subscribe('mcdk:download-progress', (p) => {
    if (alive) progress.value = p
  })
  onBeforeUnmount(() => {
    alive = false
    off()
  })

  async function apply(
    kind: 'detect' | 'download' | null,
    call: () => ReturnType<typeof toolsApi.mcdkStatus>
  ): Promise<void> {
    const seq = ++requestSeq
    busy.value = kind
    try {
      const next = await run(call)
      if (!alive || seq !== requestSeq) return
      status.value = next ?? status.value
    } finally {
      if (alive && seq === requestSeq) busy.value = null
    }
  }

  async function download(): Promise<void> {
    const seq = ++requestSeq
    busy.value = 'download'
    progress.value = null
    try {
      const done = await run(toolsApi.mcdkDownload, t('settings.mcdk.downloaded'))
      if (!alive || seq !== requestSeq) return
      if (done) status.value = done.status
    } finally {
      if (alive && seq === requestSeq) {
        busy.value = null
        progress.value = null
      }
    }
  }

  return {
    status,
    busy,
    progress,
    load: () => apply(null, toolsApi.mcdkStatus),
    detect: () => apply('detect', toolsApi.mcdkDetect),
    choose: () => apply(null, toolsApi.mcdkChoose),
    reset: () => apply('detect', toolsApi.mcdkReset),
    download,
    openFolder: () => void run(toolsApi.mcdkOpenFolder)
  }
}

/** 存储：位置与占用；迁移到新位置或迁回资源库，按类别清理。 */
export function useStorage() {
  const { run } = useRequest()
  const { t } = useI18n()
  const overview = ref<StorageOverview | null>(null)
  const busy = ref(false)
  /** 还没有设置资源库：存储根目录默认在资源库里，这时只显示提示，不当作错误。 */
  const needsLibrary = ref(false)
  let alive = true
  let requestSeq = 0
  onBeforeUnmount(() => {
    alive = false
  })

  async function load(): Promise<void> {
    const seq = ++requestSeq
    const result = await toolsApi.storage()
    if (!alive || seq !== requestSeq) return
    needsLibrary.value = !isOk(result) && result.code === 'library_unset'
    if (!needsLibrary.value) await apply(async () => result)
  }

  async function apply(call: () => ReturnType<typeof toolsApi.storage>, done?: string) {
    const seq = ++requestSeq
    busy.value = true
    try {
      const next = await run(call, done)
      if (!alive || seq !== requestSeq) return
      overview.value = next ?? overview.value
    } finally {
      if (alive && seq === requestSeq) busy.value = false
    }
  }

  return {
    overview,
    busy,
    needsLibrary,
    load,
    choose: () => apply(toolsApi.storageChoose, t('settings.storage.moved')),
    reset: () => apply(toolsApi.storageReset, t('settings.storage.moved')),
    clean: (category: StorageCleanable) =>
      apply(() => toolsApi.storageClean(category), t('settings.storage.cleaned')),
    open: () => void run(toolsApi.storageOpen)
  }
}
