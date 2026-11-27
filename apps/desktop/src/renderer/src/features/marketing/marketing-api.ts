import { invoke } from '../../ipc/invoke'

/** 平台功能页外框的 IPC 调用；各标签的调用在各自子目录的 *-api.ts 中。 */
export const marketingApi = {
  context: () => invoke('marketing:context', null)
}
