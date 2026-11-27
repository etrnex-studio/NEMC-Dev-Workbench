export type AccountChannel = 'domestic' | 'overseas'

/** /users/me 的语义模型。userId 属于账号标识，只用于本地去重与归属判定，不写日志。 */
export interface PlatformAccount {
  readonly userId: string
  readonly nickname: string
  readonly channel: AccountChannel
  readonly subDeveloper: boolean
}

/** 会话有效但不能作为开发者使用的原因。 */
export type AccountRestriction =
  'notRegistered' | 'deactivated' | 'unverified' | 'underReview' | 'forbidden' | 'subDeveloper'

export type IdentityStatus =
  | { readonly kind: 'active'; readonly account: PlatformAccount }
  | {
      readonly kind: 'restricted'
      readonly restriction: AccountRestriction
      readonly account?: PlatformAccount
    }

export type AvatarReview = 'reviewing' | 'accepted' | 'refused' | 'unknown'

/** 网页端“个人信息”中可以展示的部分；不含任何人身信息。 */
export interface AccountProfile {
  readonly nickname: string
  /** role 1 为开发者，2 为 UP 主。 */
  readonly role: 'developer' | 'uploader' | 'unknown'
  readonly avatarUrl: string
  readonly avatarReview: AvatarReview
  /** 开发者信息（HTML）。 */
  readonly authorInfoHtml: string
  /** 绑定的玩家账户昵称；未绑定时为空。 */
  readonly playerNickname: string
  readonly officialAuthority: string
  readonly official: boolean
  readonly level: string
  readonly exp: number
  readonly onsaleItemCount: number
  readonly uploadMax: number
  /** 竞拍保证金与收益，单位元。 */
  readonly deposit: number
  readonly income: number
  readonly unextractedIncome: number
  /** 新等级体系开启时，网页端隐藏官方认证等级、等级、积分与每月最大上传数量。 */
  readonly newLevelSystem: boolean
  /** 例如“资深开发者lv.3”；没有等级时为空。 */
  readonly developerLevel: string
}
