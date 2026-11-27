import { invoke } from '../../ipc/invoke'

/** “关于”页的 IPC 调用：应用信息、第三方许可清单与外部链接。 */
export const aboutApi = {
  info: () => invoke('app:get-info', null),
  licenses: () => invoke('app:get-licenses', null),
  openExternal: (url: string) => invoke('app:open-external', { url })
}
