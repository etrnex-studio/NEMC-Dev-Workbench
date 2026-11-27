/** 项目时间的显示：一天内用分钟或小时，30 天内用天数，更早显示日期。 */
import { formatDate } from '../../lib/date-format'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

type Translate = (key: string, values?: Record<string, unknown>) => string

export function relativeLabel(t: Translate, ms: number | null, now: number): string {
  if (ms === null) return '-'
  const diff = Math.max(0, now - ms)
  if (diff < MINUTE) return t('projects.time.now')
  if (diff < HOUR) return t('projects.time.minutes', { n: Math.floor(diff / MINUTE) })
  if (diff < DAY) return t('projects.time.hours', { n: Math.floor(diff / HOUR) })
  if (diff < 30 * DAY) return t('projects.time.days', { n: Math.floor(diff / DAY) })
  return formatDate(ms)
}
