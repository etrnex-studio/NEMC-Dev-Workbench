/** 系统消息的时间显示：7 天内用相对时间，更早的显示完整时间（与网页端一致）。 */
import { formatDateTimeSec } from '../../lib/date-format'

export type RelativeTime =
  | { readonly unit: 'full'; readonly text: string }
  | { readonly unit: 'days' | 'hours' | 'minutes'; readonly n: number }
  | { readonly unit: 'now' }

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

export function relativeTime(ms: number | null, now: number): RelativeTime {
  if (ms === null) return { unit: 'full', text: '-' }
  const diff = now - ms
  if (diff >= 7 * DAY) return { unit: 'full', text: formatDateTimeSec(ms) }
  if (diff >= DAY) return { unit: 'days', n: Math.floor(diff / DAY) }
  if (diff >= HOUR) return { unit: 'hours', n: Math.floor(diff / HOUR) }
  if (diff >= MINUTE) return { unit: 'minutes', n: Math.floor(diff / MINUTE) }
  return { unit: 'now' }
}
