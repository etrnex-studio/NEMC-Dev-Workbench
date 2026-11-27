/** 平台账号与会话的视图模型；凭据与账号标识不跨进程传输。 */
export const LOGIN_METHODS = ['cookie', 'official', 'demo'] as const
export type LoginMethod = (typeof LOGIN_METHODS)[number]

type AccountChannel = 'domestic' | 'overseas'

export type SessionState = 'unknown' | 'checking' | 'active' | 'expired' | 'restricted'

/** 与 nemc-api 的 AccountRestriction 一致，主进程映射时由类型检查保证。 */
type AccountRestriction =
  'notRegistered' | 'deactivated' | 'unverified' | 'underReview' | 'forbidden' | 'subDeveloper'

export interface SessionView {
  readonly state: SessionState
  readonly restriction?: AccountRestriction
  readonly checkedAt?: number
}

export interface AccountView {
  readonly id: string
  /** 平台昵称；用户设置了本地别名时以别名为准。 */
  readonly name: string
  readonly nickname: string
  readonly alias: string | null
  readonly channel: AccountChannel
  readonly method: LoginMethod
  readonly createdAt: number
  readonly lastUsedAt: number
  readonly session: SessionView
  /** 头像地址；没有时为空字符串，界面显示昵称首字。 */
  readonly avatarUrl: string
  /** 开发者等级，例如“资深开发者lv.3”；没有时为空字符串。 */
  readonly developerLevel: string
}

/** 账号信息弹窗：网页端“个人信息”中不涉及人身信息的部分，开发者信息已转成纯文本。 */
export interface AccountProfileView {
  readonly nickname: string
  readonly role: 'developer' | 'uploader' | 'unknown'
  readonly avatarUrl: string
  readonly avatarReview: 'reviewing' | 'accepted' | 'refused' | 'unknown'
  readonly authorInfo: string
  readonly playerNickname: string
  readonly officialAuthority: string
  readonly official: boolean
  readonly level: string
  readonly exp: number
  readonly onsaleItemCount: number
  readonly uploadMax: number
  readonly deposit: number
  readonly income: number
  readonly unextractedIncome: number
  readonly newLevelSystem: boolean
  readonly developerLevel: string
}

export interface AccountsView {
  readonly accounts: readonly AccountView[]
  readonly activeId: string | null
}

export interface LoginOutcome {
  readonly accountId: string
  /** false 表示登录的是已有账号，会话已合并到原账号。 */
  readonly isNew: boolean
}

export interface LoginProgress {
  readonly stage: 'waiting' | 'verifying'
}

export const COOKIE_HEADER_MAX_LENGTH = 16_384
export const ACCOUNT_ALIAS_MAX_LENGTH = 40

/** 登录失败时 Failure.code 的取值；受限账号为 restricted.<原因>。 */
export const LOGIN_FAILURE = {
  noCookies: 'no_cookies',
  missingCookies: 'missing_cookies',
  cancelled: 'cancelled',
  timeout: 'timeout',
  busy: 'busy',
  restrictedPrefix: 'restricted.'
} as const
