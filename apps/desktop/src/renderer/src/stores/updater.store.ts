import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import { isOk, type Result } from '@workbench/shared'
import type { UpdateStatus } from '../../../shared/dto/updater'
import { subscribe } from '../ipc/client'
import { invoke } from '../ipc/invoke'

/** 应用内更新的状态：设置 › 关于与全局的更新提示共用，以主进程推送的状态为准。 */
export const useUpdaterStore = defineStore('updater', () => {
  const status = shallowRef<UpdateStatus | null>(null)
  /** 用户点了“检查更新”：这次检查发现的新版本不再弹出全局提示。 */
  const manual = ref(false)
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
    accept(await invoke('updater:status', null))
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

  return { status, manual, load, check, download, install }
})
