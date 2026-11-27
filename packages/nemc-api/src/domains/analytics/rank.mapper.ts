import {
  asArray,
  asRecord,
  readNumber,
  readString,
  type Page,
  type PageQuery,
  type Raw
} from '../../mapping/read'
import { fromDateId, nullable, toDateId } from './analytics.mapper'
import type {
  RankBoard,
  RankCategory,
  RankChartRow,
  RankHotRow,
  RankNewBoard,
  RankNewRow,
  RankSearchRow,
  RankTrend
} from './analytics.types'

/** 榜单的 first_type（手机版）。 */
const RANK_FIRST_TYPE: Readonly<Record<RankCategory, number>> = {
  mod: 2,
  map: 1,
  texture: 3,
  lobby: 6
}

const BOARD_TYPE: Readonly<Record<RankBoard, string>> = { free: 'pe_download', paid: 'pe_sell' }

const rowsOf = (data: unknown): readonly Raw[] => asArray(asRecord(data)['data']).map(asRecord)

export const toChartParams = (board: RankBoard, category: RankCategory) => ({
  type: BOARD_TYPE[board],
  start: 0,
  span: 50,
  first_type: RANK_FIRST_TYPE[category]
})

export const toHotParams = (category: RankCategory, page: PageQuery) => ({
  type: 'pe_hot',
  ...page,
  first_type: RANK_FIRST_TYPE[category]
})

export const toSearchParams = (page: PageQuery) => ({ type: 'hot_search', ...page })

/** 新品热门：期数与 dateid 相同，都是该期结束日。 */
export const toNewParams = (category: RankCategory, date: string) => ({
  type: toDateId(date),
  first_type: RANK_FIRST_TYPE[category],
  dateid: toDateId(date)
})

export const toChartRows = (data: unknown): RankChartRow[] =>
  rowsOf(data).map((r) => ({
    rank: readNumber(r['rank']),
    change: readNumber(r['rank_change']),
    name: readString(r['item_name']),
    metric: readNumber(r['rank_metric_value'])
  }))

/** update_dt 为 YYYYMMDD，长度不对时视为没有。 */
function updatedAt(value: unknown): string | null {
  const s = readString(value)
  return s.length === 8 ? fromDateId(s) : null
}

function toHotRow(r: Raw): RankHotRow {
  return {
    rank: readNumber(r['score_rank']),
    lastRank: readNumber(r['last_rank']),
    iconUrl: readString(r['icon_url']),
    name: readString(r['res_name']),
    developer: readString(r['developer_name']),
    typeCode: readNumber(r['first_type']),
    playtime: nullable(r['avg_role_time']),
    typePlaytime: readNumber(r['type_avg_role_time']),
    rating: nullable(r['star_adjusted']),
    remarks: readNumber(r['remark_num']),
    updatedAt: updatedAt(r['update_dt']),
    onRankDays: readNumber(r['on_rank_days'])
  }
}

export function toHotPage(data: unknown): Page<RankHotRow> {
  return { items: rowsOf(data).map(toHotRow), total: readNumber(asRecord(data)['count']) }
}

function trendOf(value: unknown): RankTrend {
  const s = readString(value).toLowerCase()
  if (s.includes('up')) return 'up'
  return s.includes('down') ? 'down' : 'same'
}

const DAYS = [1, 2, 3, 4, 5, 6, 7]

export const toSearchRows = (data: unknown): RankSearchRow[] =>
  rowsOf(data).map((r) => ({
    rank: readNumber(r['rank']),
    trend: trendOf(r['change']),
    rankChange: readNumber(r['rank_change']),
    keyword: readString(r['content']),
    lastRank: readNumber(r['last_rank']),
    days: DAYS.map((d) => readNumber(r[`day_buy_role_${d}`])),
    hotValue: readNumber(r['hot_search_value'])
  }))

/** label 是形如 "[a, b, c]" 的字符串。 */
export const parseLabels = (value: unknown): string[] =>
  readString(value)
    .replace(/^\s*\[|\]\s*$/g, '')
    .split(/[,，]/)
    .map((s) => s.trim().replace(/^["']|["']$/g, ''))
    .filter(Boolean)

function toNewRow(r: Raw): RankNewRow {
  return {
    iconUrl: readString(r['icon_url']),
    name: readString(r['res_name']),
    developer: readString(r['developer_name']),
    rating: nullable(r['star_adjusted']),
    downloads: readNumber(r['cnt_buy_this']),
    playtime: readNumber(r['avg_role_time']),
    labels: parseLabels(r['label'])
  }
}

export function toNewBoard(data: unknown): RankNewBoard {
  const rows = rowsOf(data)
  const first = rows[0]
  const period = first
    ? {
        week: readNumber(first['week_of_year']),
        startDate: fromDateId(first['start_date']),
        endDate: fromDateId(first['end_date'])
      }
    : null
  return { period, items: rows.map(toNewRow) }
}
