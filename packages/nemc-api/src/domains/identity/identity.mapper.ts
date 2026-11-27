import type { AccountRestriction, PlatformAccount } from './identity.types'

/** /users/me 的特殊业务状态（证据 B：网页端 checkin 页的分支）。 */
const RESTRICTIONS: Readonly<Record<string, AccountRestriction>> = {
  not_registered: 'notRegistered',
  logoff: 'deactivated',
  unrealname: 'unverified',
  account_reviewing: 'underReview',
  forbidden: 'forbidden'
}

export function restrictionFromStatus(status: string | undefined): AccountRestriction | undefined {
  return status === undefined ? undefined : RESTRICTIONS[status]
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

// 平台布尔字段有 true、1、"1" 几种写法
const flag = (value: unknown): boolean => value === true || value === 1 || value === '1'

function readId(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return typeof value === 'string' ? value.trim() : ''
}

/** 缺少 user_id 时返回 undefined；其余字段缺失按默认值处理，未知字段忽略。 */
export function toPlatformAccount(data: unknown): PlatformAccount | undefined {
  if (!isRecord(data)) return undefined
  const userId = readId(data['user_id'])
  if (!userId) return undefined
  return {
    userId,
    nickname: typeof data['nickname'] === 'string' ? data['nickname'].trim() : '',
    channel: flag(data['is_oversea']) ? 'overseas' : 'domestic',
    subDeveloper: flag(data['is_sub_developer'])
  }
}
