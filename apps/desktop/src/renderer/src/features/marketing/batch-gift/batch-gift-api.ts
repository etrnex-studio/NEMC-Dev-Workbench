import type { BatchGiftOrderQuery } from '../../../../../shared/dto/marketing'
import { invoke } from '../../../ipc/invoke'

/** 批量赠送相关的 IPC 调用。 */
export const batchGiftApi = {
  orders: (query: BatchGiftOrderQuery, start: number) =>
    invoke('batch-gift:orders', { query, start, span: 10 }),
  detail: (id: string) => invoke('batch-gift:detail', { id }),
  saveTemplate: () => invoke('batch-gift:save-template', null),
  exportDetail: (id: string) => invoke('batch-gift:export-detail', { id }),
  create: () => invoke('batch-gift:create', null),
  sendCode: (id: string) => invoke('batch-gift:send-code', { id }),
  pay: (id: string, code: string) => invoke('batch-gift:pay', { id, code }),
  remove: (id: string) => invoke('batch-gift:remove', { id })
}
