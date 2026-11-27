import { mapOk, type Result } from '@workbench/shared'
import { getItemHotWeekRank, getRankList, getRankList_us } from '../../endpoints/endpoints.gen'
import type { Page, PageQuery } from '../../mapping/read'
import type { Transport } from '../../transport/transport'
import type {
  RankBoard,
  RankCategory,
  RankChartRow,
  RankHotRow,
  RankNewBoard,
  RankSearchRow
} from './analytics.types'
import {
  toChartParams,
  toChartRows,
  toHotPage,
  toHotParams,
  toNewBoard,
  toNewParams,
  toSearchParams,
  toSearchRows
} from './rank.mapper'

/** 作品榜单（手机版）。 */
export interface RankService {
  /** 手游免费榜或畅销榜，前 50。 */
  rankChart(board: RankBoard, category: RankCategory): Promise<Result<RankChartRow[]>>
  rankHot(category: RankCategory, page: PageQuery): Promise<Result<Page<RankHotRow>>>
  rankSearch(page: PageQuery): Promise<Result<RankSearchRow[]>>
  /** date 为该期结束日。 */
  rankNew(category: RankCategory, date: string): Promise<Result<RankNewBoard>>
}

export function createRankService(transport: Transport): RankService {
  const get = async <T>(
    path: string,
    query: Readonly<Record<string, string | number>>,
    map: (data: unknown) => T
  ): Promise<Result<T>> => {
    const result = await transport.request({ method: 'GET', path, query })
    return mapOk(result, (v) => map(v))
  }
  return {
    rankChart: (board, category) =>
      get(getRankList.path(), toChartParams(board, category), toChartRows),
    rankHot: (category, page) => get(getRankList_us.path(), toHotParams(category, page), toHotPage),
    rankSearch: (page) => get(getRankList_us.path(), toSearchParams(page), toSearchRows),
    rankNew: (category, date) =>
      get(getItemHotWeekRank.path(), toNewParams(category, date), toNewBoard)
  }
}
