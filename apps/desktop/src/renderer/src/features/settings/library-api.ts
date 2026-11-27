import { invoke } from '../../ipc/invoke'

/** 资源库设置的 IPC 调用。 */
export const libraryApi = {
  status: () => invoke('library:status', null),
  /** 使用建议位置。 */
  confirm: () => invoke('library:confirm', null),
  choose: () => invoke('library:choose', null),
  open: () => invoke('library:open-folder', null)
}
