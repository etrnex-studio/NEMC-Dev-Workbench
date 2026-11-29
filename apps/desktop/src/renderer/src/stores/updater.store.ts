import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import { isOk, type Result } from '@workbench/shared'
import type { UpdateStatus } from '../../../shared/dto/updater'
import { subscribe } from '../ipc/client'
import { invoke } from '../ipc/invoke'

const SKIPPED_KEY = 'nw.update-skipped'

function readSkipped(): string | null {
  try {
    return localStorage.getItem(SKIPPED_KEY)
  } catch {
    return null
  }
}

function writeSkipped(version: string | null): void {
  try {
    if (version) localStorage.setItem(SKIPPED_KEY, version)
    else localStorage.removeItem(SKIPPED_KEY)
  } catch {
    // 记不住时最多下次启动再提示一次
  }
}

/** 应用内更新的状态：设置 › 关于与主窗口更新日志弹窗共用，以主进程推送的状态为准。 */
export const useUpdaterStore = defineStore('updater', () => {
  const status = shallowRef<UpdateStatus | null>(null)
  const currentVersion = ref<string | null>(null)
  /** 用户点了“检查更新”：本次检查发现新版本时无视“跳过此版本”直接展示弹窗。 */
  const manual = ref(false)
  const changelogOpen = ref(false)
  const skippedVersion = ref<string | null>(readSkipped())
  let subscribed = false

  function accept(result: Result<UpdateStatus>): Result<UpdateStatus> {
    if (isOk(result)) status.value = result.value
    return result
  }

  async function load(): Promise<void> {
    if (!subscribed) {
      subscribed = true
      subscribe('updater:changed', (next) => (status.value = next))
    }
    const [next, info] = await Promise.all([
      invoke('updater:status', null),
      currentVersion.value ? Promise.resolve(null) : invoke('app:get-info', null)
    ])
    accept(next)
    if (info && isOk(info)) currentVersion.value = info.value.version
  }

  async function check(): Promise<Result<UpdateStatus>> {
    manual.value = true
    try {
      return accept(await invoke('updater:check', null))
    } finally {
      manual.value = false
    }
  }

  const download = async (): Promise<Result<UpdateStatus>> =>
    accept(await invoke('updater:download', null))

  const install = (): Promise<Result<null>> => invoke('updater:install', null)

  const openChangelog = (): void => void (changelogOpen.value = true)
  const closeChangelog = (): void => void (changelogOpen.value = false)

  function skipVersion(version: string): void {
    skippedVersion.value = version
    writeSkipped(version)
    changelogOpen.value = false
  }

  return {
    status,
    currentVersion,
    manual,
    changelogOpen,
    skippedVersion,
    load,
    check,
    download,
    install,
    openChangelog,
    closeChangelog,
    skipVersion
  }
})
