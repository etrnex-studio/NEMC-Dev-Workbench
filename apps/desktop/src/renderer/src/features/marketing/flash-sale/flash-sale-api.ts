import { invoke } from '../../../ipc/invoke'

/** 周末秒杀相关的 IPC 调用。 */
export const flashSaleApi = {
  calendar: () => invoke('flash-sale:calendar', null),
  findItem: (itemId: string) => invoke('flash-sale:find-item', { itemId }),
  apply: (itemId: string, date: string, quantity: number) =>
    invoke('flash-sale:apply', { itemId, date, quantity }),
  history: () => invoke('flash-sale:history', null),
  openExternal: (url: string) => invoke('app:open-external', { url })
}
