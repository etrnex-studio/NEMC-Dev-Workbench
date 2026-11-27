import { createHmac, randomBytes } from 'node:crypto'
import type {
  ApprovalTarget,
  DeveloperService,
  Member,
  MemberConfig,
  ReviewApproval
} from '@workbench/nemc-api'
import { fail, isOk, mapOk, ok, type Result } from '@workbench/shared'
import type {
  MemberCandidateView,
  MemberConfigView,
  MemberPermissions,
  MembersView,
  MemberView
} from '../../../../shared/dto/developer'
import { htmlToText } from '../../../infra/html-text'
import { safeImageUrl } from '../../../infra/image-url'
import type { WebappContext } from '../webapp.context'

export type ApprovalIssuer = (target: ApprovalTarget) => ReviewApproval

/** 成员的平台用户 ID 不交给界面：界面拿到的是带进程内密钥的 HMAC 摘要。 */
export function createMemberKeys(secret: Uint8Array = randomBytes(16)) {
  return (uid: string): string =>
    createHmac('sha256', secret).update(uid).digest('base64url').slice(0, 22)
}

type KeyOf = ReturnType<typeof createMemberKeys>

function toMemberView(member: Member, keyOf: KeyOf): MemberView {
  return {
    key: keyOf(member.uid),
    nickname: member.nickname,
    avatarUrl: safeImageUrl(member.avatarUrl),
    core: member.core,
    developer: member.developer,
    betaLogin: member.betaLogin,
    status: member.status,
    authStatus: member.authStatus,
    permissions: member.permissions
  }
}

const EMPTY_CONFIG: MemberConfigView = {
  authNotice: '',
  authDeadline: '',
  authEnabled: false,
  subPermissionEnabled: false
}

function toConfigView(config: Result<MemberConfig>): MemberConfigView {
  if (!isOk(config)) return EMPTY_CONFIG
  const c = config.value
  return {
    authNotice: htmlToText(c.authNotice),
    authDeadline: htmlToText(c.authDeadline),
    authEnabled: c.authEnabled,
    subPermissionEnabled: c.subPermissionEnabled
  }
}

/** 成员列表、本人核心开关与成员页配置；配置读取失败时按默认值显示，不阻塞列表。 */
export async function loadMembers(
  developer: DeveloperService,
  keyOf: KeyOf
): Promise<Result<MembersView>> {
  const [list, config, selfCore] = await Promise.all([
    developer.members(),
    developer.memberConfig(),
    developer.selfCore()
  ])
  if (!isOk(list)) return list
  return ok({
    members: list.value.items.map((m) => toMemberView(m, keyOf)),
    count: list.value.total,
    selfCore: isOk(selfCore) && selfCore.value,
    config: toConfigView(config)
  })
}

/** 按昵称查找可邀请的成员；头像只保留可以显示的地址。 */
export async function searchMember(
  developer: DeveloperService,
  nickname: string
): Promise<Result<MemberCandidateView>> {
  return mapOk(await developer.searchMember(nickname), (found) => ({
    ...found,
    avatarUrl: safeImageUrl(found.avatarUrl)
  }))
}

type Act = (developer: DeveloperService, uid: string) => Promise<Result<null>>

export interface MemberWrites {
  remove(key: string): Promise<Result<null>>
  setCore(key: string, core: boolean): Promise<Result<null>>
  setDeveloper(key: string, developer: boolean): Promise<Result<null>>
  setBetaLogin(key: string, enabled: boolean): Promise<Result<null>>
  setPermissions(key: string, permissions: MemberPermissions): Promise<Result<null>>
  requestAuth(key: string): Promise<Result<null>>
}

/** 成员写操作：先在当前账号的成员列表中按标识找到成员，再发出写请求。 */
export function createMemberWrites(
  ctx: WebappContext,
  keyOf: KeyOf,
  issue: ApprovalIssuer | undefined
): MemberWrites {
  const act = (endpoint: string, key: string, run: Act) =>
    ctx.gate.write(endpoint, async (client) => {
      const list = await client.developer.members()
      if (!isOk(list)) return list
      const member = list.value.items.find((m) => keyOf(m.uid) === key)
      if (!member) return fail('invalid', '协作成员已不在列表中', { code: 'member_missing' })
      return run(client.developer, member.uid)
    })
  return {
    remove: (key) =>
      act('deleteMember', key, async (d, uid) =>
        issue
          ? d.removeMember(uid, issue)
          : fail('invalid', '删除成员需要审批凭证登记处', { code: 'approval_unavailable' })
      ),
    setCore: (key, core) => act('setMemberRole', key, (d, uid) => d.setMemberCore(uid, core)),
    setDeveloper: (key, developer) =>
      act('setMemberRole', key, (d, uid) => d.setMemberDeveloper(uid, developer)),
    setBetaLogin: (key, enabled) =>
      act('setBetaLoginPermission', key, (d, uid) => d.setMemberBetaLogin(uid, enabled)),
    setPermissions: (key, permissions) =>
      act('setMemberPermission', key, (d, uid) => d.setMemberPermissions(uid, permissions)),
    requestAuth: (key) => act('putSubAccountAuth', key, (d, uid) => d.requestMemberAuth(uid))
  }
}
