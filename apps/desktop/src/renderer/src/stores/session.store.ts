import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { isOk, type Failure, type Result } from '@workbench/shared'
import type { AccountsView, LoginOutcome, LoginProgress } from '../../../shared/dto/accounts'
import { subscribe } from '../ipc/client'
import { invoke } from '../ipc/invoke'

export type LoginStage = 'idle' | LoginProgress['stage']

/** 平台账号与会话状态：主进程是唯一来源，这里缓存视图并订阅变化。 */
export const useSessionStore = defineStore('session', () => {
  const view = ref<AccountsView | null>(null)
  const failure = ref<Failure | null>(null)
  const loginStage = ref<LoginStage>('idle')
  const ready = computed(() => view.value !== null || failure.value !== null)
  const accounts = computed(() => view.value?.accounts ?? [])
  const active = computed(() => accounts.value.find((a) => a.id === view.value?.activeId) ?? null)
  let subscribed = false

  function accept(result: Result<AccountsView>): Result<AccountsView> {
    if (isOk(result)) view.value = result.value
    failure.value = isOk(result) ? null : result
    return result
  }

  async function init(): Promise<void> {
    if (!subscribed) {
      subscribed = true
      subscribe('session:changed', (next) => void (view.value = next))
      subscribe('login:progress', (progress) => void (loginStage.value = progress.stage))
    }
    accept(await invoke('accounts:list', null))
  }

  const switchTo = async (id: string) => accept(await invoke('accounts:switch', { id }))
  const rename = async (id: string, alias: string | null) =>
    accept(await invoke('accounts:rename', { id, alias }))
  const remove = async (id: string) => accept(await invoke('accounts:remove', { id }))
  const refresh = async () => accept(await invoke('session:refresh', null))

  const loginWithCookie = (header: string): Promise<Result<LoginOutcome>> =>
    invoke('login:cookie', { header })

  async function loginOfficial(): Promise<Result<LoginOutcome>> {
    loginStage.value = 'waiting'
    try {
      return await invoke('login:official', null)
    } finally {
      loginStage.value = 'idle'
    }
  }

  const cancelLogin = async (): Promise<void> => void (await invoke('login:cancel', null))
  const loginDemo = (): Promise<Result<LoginOutcome>> => invoke('login:demo', null)

  return {
    view,
    failure,
    ready,
    loginStage,
    accounts,
    active,
    init,
    switchTo,
    rename,
    remove,
    refresh,
    loginWithCookie,
    loginOfficial,
    loginDemo,
    cancelLogin
  }
})
