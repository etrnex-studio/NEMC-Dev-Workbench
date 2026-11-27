import { invoke } from '../../ipc/invoke'

/** 首页用到的 IPC：广场数据、新闻，以及组件计数与最近提审的组件（提醒来自 badges store）。 */
export const homeApi = {
  square: () => invoke('community:square', null),
  news: () => invoke('community:news', null),
  counts: () =>
    invoke('listing:counts', { types: [], statuses: ['online', 'reviewing', 'rejected', 'draft'] }),
  recent: (span: number) =>
    invoke('listing:list', {
      start: 0,
      span,
      keyword: '',
      statuses: [],
      types: [],
      playPlan: null,
      sort: { key: 'submittedAt', order: 'desc' }
    }),
  openExternal: (url: string) => invoke('app:open-external', { url })
}
