/** 开发者中心：等级、月度贡献、信用分、协作成员的 IPC 契约与通道白名单。 */
import type { Page } from '@workbench/nemc-api'
import type {
  DeveloperBadge,
  DeveloperOverview,
  MemberCandidateView,
  MemberPermissions,
  MembersView,
  RankRowView,
  RuleBreakView
} from '../../dto/developer'

type MemberKey = { key: string }

export interface DeveloperContract {
  /** 未登录时为 null。 */
  'developer:overview': { request: null; response: DeveloperOverview | null }
  'developer:badge': { request: null; response: DeveloperBadge }
  'developer:rank': { request: null; response: readonly RankRowView[] }
  'developer:rule-breaks': {
    request: { start: number; span: number }
    response: Page<RuleBreakView>
  }
  /** 用户打开信用分标签时清除红点。 */
  'developer:read-credit': { request: null; response: null }
  'developer:members': { request: null; response: MembersView }
  'developer:search-member': { request: { nickname: string }; response: MemberCandidateView }
  'developer:add-member': { request: { nickname: string }; response: null }
  /** 删除成员与撤销邀请共用。 */
  'developer:remove-member': { request: MemberKey; response: null }
  'developer:set-self-core': { request: { core: boolean }; response: null }
  'developer:set-member-core': { request: MemberKey & { core: boolean }; response: null }
  'developer:set-member-developer': { request: MemberKey & { developer: boolean }; response: null }
  'developer:set-member-beta': { request: MemberKey & { enabled: boolean }; response: null }
  'developer:set-member-permissions': {
    request: MemberKey & { permissions: MemberPermissions }
    response: null
  }
  'developer:request-member-auth': { request: MemberKey; response: null }
}

export const DEVELOPER_CHANNELS = [
  'developer:overview',
  'developer:badge',
  'developer:rank',
  'developer:rule-breaks',
  'developer:read-credit',
  'developer:members',
  'developer:search-member',
  'developer:add-member',
  'developer:remove-member',
  'developer:set-self-core',
  'developer:set-member-core',
  'developer:set-member-developer',
  'developer:set-member-beta',
  'developer:set-member-permissions',
  'developer:request-member-auth'
] as const satisfies readonly (keyof DeveloperContract)[]
