/** 玩家反馈管理的日期区间与文本处理；平台时间按本地时区换算。 */
import type { CommunityDateRange } from '../../../../shared/dto/community'
import { formatDate } from '../../lib/date-format'

/** 日期选择器的区间（毫秒）转成平台的 YYYYMMDD 区间。 */
export const toDateRange = (range: [number, number] | null): CommunityDateRange | null =>
  range ? { from: formatDate(range[0], ''), to: formatDate(range[1], '') } : null

// 网页端输入回复时去掉表情符号
const EMOJI = /\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]|\u{FE0F}|\u{200D}/gu

export const stripEmoji = (text: string): string => text.replace(EMOJI, '')
