import type { RankBoard, RankCategory } from '../../../../shared/dto/analytics'
import { invoke } from '../../ipc/invoke'

/** 作品榜单相关的 IPC 调用。 */
export const rankApi = {
  context: () => invoke('rank:context', null),
  chart: (board: RankBoard, category: RankCategory) => invoke('rank:chart', { board, category }),
  hot: (category: RankCategory, start: number) => invoke('rank:hot', { category, start }),
  search: (start: number) => invoke('rank:search', { start }),
  fresh: (category: RankCategory, date: string) => invoke('rank:new', { category, date })
}
