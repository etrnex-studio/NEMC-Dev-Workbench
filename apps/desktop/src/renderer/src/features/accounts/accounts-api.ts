import { invoke } from '../../ipc/invoke'

/** 账号管理页的 IPC 调用；账号列表与切换经由 session store。 */
export const accountsApi = {
  profile: (id: string) => invoke('accounts:profile', { id })
}
