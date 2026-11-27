/** 开发者中心的视图模型；平台 HTML 已在主进程转成纯文本，成员的平台用户 ID 不跨进程传输。 */
import type {
  MemberAuthStatus,
  MemberPermissions,
  MemberStatus,
  RuleBreakStatus
} from '@workbench/nemc-api'

export type { MemberAuthStatus, MemberPermissions, MemberStatus } from '@workbench/nemc-api'

/** 经验刻度的一格：level 为“LV.n”中的 n；upgrade 为“即将升阶”，max 为“MAX”。 */
export interface LevelScaleCell {
  readonly kind: 'level' | 'upgrade' | 'max'
  readonly level: number
  readonly exp: number
  readonly reached: boolean
}

interface NextClassView {
  readonly className: string
  readonly achieved: boolean
  /** 升阶任务说明（纯文本）。 */
  readonly condition: string
}

export interface LevelView {
  readonly classNo: number
  readonly level: number
  readonly className: string
  /** 例如“资深开发者lv.2”，用于标签副标题。 */
  readonly title: string
  readonly totalExp: number
  /** 下一级门槛（平台的 exp_ceiling）。 */
  readonly expCeiling: number
  /** 进度百分比，0–100。 */
  readonly percent: number
  /** 进度已满：第 1–4 阶显示“经验已满”，第 5 阶显示“MAX”。 */
  readonly full: boolean
  /** 第 5 阶：没有下一阶。 */
  readonly topClass: boolean
  readonly scale: readonly LevelScaleCell[]
  readonly next: NextClassView | null
}

interface MonthView {
  readonly year: string
  readonly month: string
}

export interface ContributionView {
  /** 称号档位 1–5；-1 表示暂无数据。 */
  readonly tier: number
  /** 来自运营配置 grade_config 的称号名称。 */
  readonly title: string | null
  readonly rank: number
  readonly score: number
  readonly month: MonthView | null
  /** 标签副标题使用的档位：网络游戏指数更高时取网络游戏档位。 */
  readonly tabTier: number
}

export interface DeveloperOverview {
  readonly demo: boolean
  /** 平台没有为该账号开放开发者等级页面（new_level_show_page 为假）。 */
  readonly hidden: boolean
  /** 本人昵称，排行榜据此高亮本人。 */
  readonly nickname: string
  readonly tutorialUrl: string
  /** 违规记录“我要申述”打开的网页端问题反馈页；演示账号为空。 */
  readonly appealUrl: string
  readonly level: LevelView
  readonly contribution: ContributionView
  readonly credit: { readonly score: number; readonly unread: boolean }
}

/** 侧栏入口：显示条件与信用分红点。 */
export interface DeveloperBadge {
  readonly visible: boolean
  readonly creditUnread: boolean
}

export interface RankRowView {
  readonly rank: number
  readonly nickname: string
  readonly avatarUrl: string
  readonly score: number
}

export interface DateParts {
  readonly year: number
  readonly month: number
  readonly day: number
}

export interface RuleBreakView {
  /** 能识别为日期时给出年月日，否则界面显示原文。 */
  readonly date: DateParts | null
  readonly dateText: string
  readonly levelName: string
  readonly description: string
  readonly status: RuleBreakStatus
}

export interface MemberView {
  /** 主进程签发的不透明标识，写操作用它指代成员。 */
  readonly key: string
  readonly nickname: string
  readonly avatarUrl: string
  readonly core: boolean
  readonly developer: boolean
  readonly betaLogin: boolean
  readonly status: MemberStatus
  readonly authStatus: MemberAuthStatus
  readonly permissions: MemberPermissions
}

export interface MemberConfigView {
  readonly authNotice: string
  readonly authDeadline: string
  readonly authEnabled: boolean
  readonly subPermissionEnabled: boolean
}

export interface MembersView {
  readonly members: readonly MemberView[]
  readonly count: number
  /** 同通行证游戏账号是否为核心成员。 */
  readonly selfCore: boolean
  readonly config: MemberConfigView
}

export interface MemberCandidateView {
  readonly nickname: string
  readonly avatarUrl: string
}
