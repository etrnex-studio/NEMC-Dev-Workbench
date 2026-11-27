import { asArray, asRecord, readFlag, readNumber, readString, type Raw } from '../../mapping/read'
import type {
  SquareTrend,
  SquareAnalysis,
  SquareBanner,
  SquareContent,
  SquareMetric,
  SquareNews,
  SquareVisibility
} from './community.types'

export function toSquareVisibility(data: unknown): SquareVisibility {
  const show = asRecord(asRecord(data)['is_show'])
  return {
    square: readFlag(show['square_show']),
    dataAggregation: readFlag(show['data_aggregation_show']),
    dataAnalysis: readFlag(show['data_analysis_show'])
  }
}

const banners = (value: unknown): SquareBanner[] =>
  asArray(value)
    .map(asRecord)
    .map((b) => ({ image: readString(b['content_pic']), target: readString(b['jump_target']) }))
    .filter((b) => b.image)

/** 内容在 data.data 之下，比其他接口多一层。tips 只用于曝光埋点，不读取。 */
export function toSquareContent(data: unknown): SquareContent {
  const d = asRecord(asRecord(data)['data'])
  return { banners: banners(d['banner']), popups: banners(d['popup_window']) }
}

export function toSquareNews(data: unknown): SquareNews {
  const d = asRecord(data)
  return {
    total: readNumber(d['count']),
    items: asArray(d['data'])
      .map(asRecord)
      .map((n) => ({
        title: readString(n['title']),
        link: readString(n['link']),
        icon: readString(n['type'])
      }))
  }
}

const trend = (diff: number): SquareTrend => (diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat')

function metric(d: Raw, keys: readonly [string, string, string]): SquareMetric {
  const [value, diff, reference] = keys
  return {
    value: readNumber(d[value]),
    trend: trend(readNumber(d[diff])),
    reference: readNumber(d[reference])
  }
}

export function toSquareAnalysis(data: unknown): SquareAnalysis {
  const d = asRecord(data)
  return {
    monthDiamond: metric(d, ['this_month_diamond', 'month_diamond_diff', 'last_month_diamond']),
    dayDiamond: metric(d, ['yesterday_diamond', 'day_diamond_diff', 'days_14_average_diamond']),
    monthDownload: metric(d, ['this_month_download', 'month_download_diff', 'last_month_download']),
    dayDownload: metric(d, ['yesterday_download', 'day_download_diff', 'days_14_average_download'])
  }
}
