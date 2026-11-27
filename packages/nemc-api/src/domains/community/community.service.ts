import { mapOk, type Result } from '@workbench/shared'
import {
  getShowDataAnalysis,
  getSquareAnalysis,
  getSquareData,
  getSquareNews
} from '../../endpoints/endpoints.gen'
import type { Transport } from '../../transport/transport'
import type { SquareAnalysis, SquareContent, SquareNews, SquareVisibility } from './community.types'
import { createFeedbackApi, type FeedbackApi } from './feedback.service'
import { createMailApi, type MailApi } from './mail.service'
import {
  toSquareAnalysis,
  toSquareContent,
  toSquareNews,
  toSquareVisibility
} from './square.mapper'

/** 广场（首页）用到的只读数据。 */
interface SquareApi {
  squareVisibility(): Promise<Result<SquareVisibility>>
  /** 活动轮播与弹窗广告。 */
  squareContent(): Promise<Result<SquareContent>>
  /** 原样返回；“至少 5 条才显示”等规则由使用方处理。 */
  squareNews(): Promise<Result<SquareNews>>
  /** 最新数据（截止昨日）；data_aggregation_show 为假时网页端不请求。 */
  squareAnalysis(): Promise<Result<SquareAnalysis>>
}

/** 玩家反馈、系统消息、问题反馈与广场。 */
export interface CommunityService extends FeedbackApi, MailApi, SquareApi {}

const map = <T, U>(result: Result<T>, fn: (value: T) => U): Result<U> => mapOk(result, (v) => fn(v))

function createSquareApi(transport: Transport): SquareApi {
  const get = (path: string, query?: Record<string, string>) =>
    transport.request({ method: 'GET', path, query })
  return {
    squareVisibility: async () =>
      map(
        await get(getShowDataAnalysis.path(), {
          setting: 'data_aggregation_show,data_analysis_show,square_show'
        }),
        toSquareVisibility
      ),
    squareContent: async () => map(await get(getSquareData.path()), toSquareContent),
    squareNews: async () => map(await get(getSquareNews.path()), toSquareNews),
    squareAnalysis: async () => map(await get(getSquareAnalysis.path()), toSquareAnalysis)
  }
}

export function createCommunityService(transport: Transport): CommunityService {
  return {
    ...createFeedbackApi(transport),
    ...createMailApi(transport),
    ...createSquareApi(transport)
  }
}
