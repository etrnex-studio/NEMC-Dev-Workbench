/** 开发者中心：等级、月度贡献、信用分、协作成员的语义类型。 */

/** 等级表中的一级；expCeiling 为该级的累计经验上限，达到后进入下一级。 */
export interface DeveloperClassStep {
  readonly classNo: number
  readonly level: number
  readonly className: string
  readonly expCeiling: number
}

export interface ContributionStanding {
  /** 称号档位 1–5；-1 表示本月暂无数据。 */
  readonly tier: number
  readonly rank: number
  readonly score: number
}

export interface OwnLevel {
  /** 排行榜按它比对本人（平台字段 nickname）。 */
  readonly nickname: string
  readonly classNo: number
  readonly level: number
  readonly totalExp: number
  readonly expFloor: number
  readonly expCeiling: number
  readonly nextClassName: string
  readonly upgradeAchieved: boolean
  /** 升阶任务说明，平台 HTML。 */
  readonly upgradeConditionHtml: string
  readonly contribution: ContributionStanding
  /** 网络游戏能力贡献：工作台不做该榜，只用于标签副标题的取舍。 */
  readonly netgame: ContributionStanding & { readonly shown: boolean }
  /** 统计月份原文，形如 YYYY-MM。 */
  readonly contributionMonth: string
  /** 信用分，满分 12。 */
  readonly creditScore: number
}

export interface LevelSetting {
  /** 为假时网页端移除整个“账号管理”分组。 */
  readonly showPage: boolean
  readonly tutorialUrl: string
}

export interface ContributionTitle {
  readonly name: string
  readonly description: string
}

/** 运营配置 grade_config。 */
export interface GradeConfig {
  readonly baseRuleHtml: string
  /** 档位（"1"–"5"）→ 称号与描述。 */
  readonly contributionTitles: Readonly<Record<string, ContributionTitle>>
  readonly contributionRuleHtml: string
  readonly creditRuleHtml: string
}

export interface ContributionRankRow {
  readonly rank: number
  readonly nickname: string
  readonly avatarUrl: string
  readonly score: number
}

export type RuleBreakStatus = 'active' | 'expired' | 'unknown'

export interface RuleBreak {
  /** 日期原文。 */
  readonly date: string
  readonly levelName: string
  readonly descriptionHtml: string
  readonly status: RuleBreakStatus
}

/** 信用分红点：配置版本与已读版本都存在且不相等时为未读。 */
export interface CreditNotice {
  readonly unread: boolean
  /** 清除红点时回传的配置版本。 */
  readonly version: number | string
}

/** 运营配置 member_Config 与 client_common_switch 中协作成员页用到的部分。 */
export interface MemberConfig {
  readonly headTextHtml: string
  readonly authorityHtml: string
  readonly guideHtml: string
  readonly authNotice: string
  /** auth_final_text，其中的时间占位符已替换。 */
  readonly authDeadline: string
  readonly authEnabled: boolean
  /** 是否显示三项细分开发权限。 */
  readonly subPermissionEnabled: boolean
}

export type MemberStatus = 'pending' | 'accepted' | 'rejected' | 'unknown'
export type MemberAuthStatus = 'none' | 'waiting' | 'done' | 'unknown'

export interface MemberPermissions {
  /** 开发阶段允许配置、部署与热更。 */
  readonly develop: boolean
  /** 上线阶段允许控制台调试。 */
  readonly online: boolean
  /** 允许从云端列表下载源文件。 */
  readonly download: boolean
}

export interface Member {
  /** 平台用户 ID，只在主进程中用于写操作，不交给界面。 */
  readonly uid: string
  readonly nickname: string
  readonly avatarUrl: string
  readonly core: boolean
  readonly developer: boolean
  readonly betaLogin: boolean
  readonly status: MemberStatus
  readonly authStatus: MemberAuthStatus
  readonly permissions: MemberPermissions
}

export interface MemberCandidate {
  readonly nickname: string
  readonly avatarUrl: string
}
