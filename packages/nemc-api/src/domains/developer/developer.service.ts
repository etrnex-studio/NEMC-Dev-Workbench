import { isOk, mapOk, type Result } from '@workbench/shared'
import type { ApprovalTarget, ReviewApproval } from '../../approval/approval'
import {
  addMember,
  deleteMember,
  getCommonConfig,
  getContributionRank,
  getMcConstants,
  getMembers,
  getNewLevelSetting,
  getOwnLevel,
  getRedSpotCnt,
  getRuleBreak,
  getUserInfo,
  putSubAccountAuth,
  readSportRemove,
  searchMembers,
  setBetaLoginPermission,
  setCoreSwitch,
  setMemberPermission,
  setMemberRole
} from '../../endpoints/endpoints.gen'
import { asRecord, readFlag, type Page, type PageQuery } from '../../mapping/read'
import type { Transport } from '../../transport/transport'
import {
  toClassSteps,
  toCreditNotice,
  toGradeConfig,
  toLevelSetting,
  toOwnLevel,
  toRankPage,
  toRuleBreakPage
} from './developer.mapper'
import type {
  ContributionRankRow,
  CreditNotice,
  DeveloperClassStep,
  GradeConfig,
  LevelSetting,
  Member,
  MemberCandidate,
  MemberConfig,
  MemberPermissions,
  OwnLevel,
  RuleBreak
} from './developer.types'
import { toCandidate, toMemberConfig, toMembersPage, toPermissionBody } from './members.mapper'

/** 开发者中心：等级、月度贡献、信用分、协作成员。uid 为成员的平台用户 ID。 */
export interface DeveloperService {
  ownLevel(): Promise<Result<OwnLevel>>
  levelSetting(): Promise<Result<LevelSetting>>
  classSteps(): Promise<Result<DeveloperClassStep[]>>
  gradeConfig(): Promise<Result<GradeConfig>>
  /** 模组能力贡献榜前 10 名；网页端也只取这些，没有分页。 */
  contributionRank(): Promise<Result<Page<ContributionRankRow>>>
  ruleBreaks(page: PageQuery): Promise<Result<Page<RuleBreak>>>
  creditNotice(): Promise<Result<CreditNotice>>
  /** 清除信用分红点：把已读版本设为当前配置版本。 */
  markCreditViewed(version: number | string): Promise<Result<null>>
  /** member_Config 读取失败时整体失败；细分权限开关读取失败时按关闭处理。 */
  memberConfig(): Promise<Result<MemberConfig>>
  /** 协作成员一次取 100 条（平台上限 50 人）。 */
  members(): Promise<Result<Page<Member>>>
  /** 同通行证游戏账号是否为核心成员（users/me 的 is_core）。 */
  selfCore(): Promise<Result<boolean>>
  searchMember(nickname: string): Promise<Result<MemberCandidate>>
  addMember(nickname: string): Promise<Result<null>>
  /** 删除成员与撤销邀请共用；DELETE 需要一次性审批凭证，由持有同一登记处的调用方签发。 */
  removeMember(uid: string, issue: ApprovalIssuer): Promise<Result<null>>
  setSelfCore(core: boolean): Promise<Result<null>>
  setMemberCore(uid: string, core: boolean): Promise<Result<null>>
  setMemberDeveloper(uid: string, developer: boolean): Promise<Result<null>>
  setMemberBetaLogin(uid: string, enabled: boolean): Promise<Result<null>>
  setMemberPermissions(uid: string, permissions: MemberPermissions): Promise<Result<null>>
  requestMemberAuth(uid: string): Promise<Result<null>>
}

type ApprovalIssuer = (target: ApprovalTarget) => ReviewApproval

const map = <T, U>(result: Result<T>, fn: (value: T) => U): Result<U> => mapOk(result, (v) => fn(v))

const toNull = (result: Result<unknown>): Result<null> => map(result, () => null)

const settingOf = (data: unknown): unknown => asRecord(data)['setting']

type Reads = Pick<
  DeveloperService,
  | 'ownLevel'
  | 'levelSetting'
  | 'classSteps'
  | 'gradeConfig'
  | 'contributionRank'
  | 'ruleBreaks'
  | 'creditNotice'
  | 'memberConfig'
  | 'members'
  | 'selfCore'
  | 'searchMember'
>
type Writes = Omit<DeveloperService, keyof Reads>
type Query = Record<string, string | number | undefined>

function createReads(transport: Transport): Reads {
  const get = (path: string, query?: Query) => transport.request({ method: 'GET', path, query })
  return {
    ownLevel: async () => map(await get(getOwnLevel.path()), toOwnLevel),
    levelSetting: async () => map(await get(getNewLevelSetting.path()), toLevelSetting),
    classSteps: async () => map(await get(getMcConstants.path()), toClassSteps),
    gradeConfig: async () =>
      map(await get(getCommonConfig.path('grade_config')), (d) => toGradeConfig(settingOf(d))),
    contributionRank: async () =>
      map(await get(getContributionRank.path(), { start: 0, span: 10 }), toRankPage),
    ruleBreaks: async (page) => map(await get(getRuleBreak.path(), { ...page }), toRuleBreakPage),
    creditNotice: async () => map(await get(getRedSpotCnt.path()), toCreditNotice),
    memberConfig: async () => {
      const [member, switches] = await Promise.all([
        get(getCommonConfig.path('member_Config')),
        get(getCommonConfig.path('client_common_switch'))
      ])
      const switchSetting = isOk(switches) ? settingOf(switches.value) : undefined
      return map(member, (d) => toMemberConfig(settingOf(d), switchSetting))
    },
    members: async () => map(await get(getMembers.path(), { start: 0, span: 100 }), toMembersPage),
    selfCore: async () =>
      map(await get(getUserInfo.path()), (d) => readFlag(asRecord(d)['is_core'])),
    searchMember: async (nickname) =>
      map(
        await transport.request({ method: 'POST', path: searchMembers.path(), body: { nickname } }),
        toCandidate
      )
  }
}

function createWrites(transport: Transport): Writes {
  const send = async (method: 'POST' | 'PUT', path: string, body?: unknown) =>
    toNull(await transport.request({ method, path, body }))
  const role = (uid: string, action: string) => setMemberRole.path(uid, action)
  return {
    markCreditViewed: (version) =>
      send('POST', readSportRemove.path(), { type: 'CREDIT_POINT_PAGE_VIEW', num: version }),
    addMember: (nickname) => send('POST', addMember.path(), { nickname }),
    removeMember: async (uid, issue) => {
      const target = { channel: 'developer', itemId: uid, action: 'deleteMember' }
      const path = deleteMember.path(target.itemId)
      const approval = { token: issue(target), target }
      return toNull(await transport.request({ method: 'DELETE', path, approval }))
    },
    setSelfCore: (core) => send('POST', setCoreSwitch.path(), { is_core: core }),
    setMemberCore: (uid, core) => send('PUT', role(uid, 'set_core'), { is_core: core ? 1 : 0 }),
    setMemberDeveloper: (uid, developer) =>
      send('PUT', role(uid, 'set_developer'), { is_developer: developer }),
    setMemberBetaLogin: (uid, enabled) =>
      send('PUT', setBetaLoginPermission.path(uid), { beta_login_permission: enabled }),
    setMemberPermissions: (uid, permissions) =>
      send('PUT', setMemberPermission.path(uid), toPermissionBody(permissions)),
    requestMemberAuth: (uid) => send('PUT', putSubAccountAuth.path(uid))
  }
}

export function createDeveloperService(transport: Transport): DeveloperService {
  return { ...createReads(transport), ...createWrites(transport) }
}
