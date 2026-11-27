import { asArray, asRecord, readFlag, readNumber, readString, type Page } from '../../mapping/read'
import type {
  Member,
  MemberAuthStatus,
  MemberCandidate,
  MemberConfig,
  MemberPermissions,
  MemberStatus
} from './developer.types'

const STATUS: Readonly<Record<string, MemberStatus>> = {
  init: 'pending',
  accept: 'accepted',
  reject: 'rejected'
}

const AUTH_STATUS: Readonly<Record<string, MemberAuthStatus>> = {
  not_auth: 'none',
  wait_auth: 'waiting',
  already_auth: 'done'
}

// 网页端把 auth_final_text 中的 {{时间}} 换成 auth_final_time
const DEADLINE_PLACEHOLDER = '{{时间}}'

/** member_Config 与 client_common_switch 两份运营配置的 setting 对象。 */
export function toMemberConfig(member: unknown, switches: unknown): MemberConfig {
  const s = asRecord(member)
  return {
    headTextHtml: readString(s['member_headText']),
    authorityHtml: readString(s['member_authority']),
    guideHtml: readString(s['addMember']),
    authNotice: readString(s['auth_notice_text']),
    authDeadline: readString(s['auth_final_text'])
      .split(DEADLINE_PLACEHOLDER)
      .join(readString(s['auth_final_time'])),
    authEnabled: readFlag(s['auth_switch']),
    subPermissionEnabled: readFlag(asRecord(switches)['dev_sub_account_permission_enable'])
  }
}

/** 只读取昵称、头像、角色、权限与状态；成员的通行证账号等人身信息不映射。 */
function toMember(row: Readonly<Record<string, unknown>>): Member {
  return {
    uid: readString(row['uid']),
    nickname: readString(row['nickname']),
    avatarUrl: readString(row['head_img']),
    core: readFlag(row['is_core']),
    developer: readFlag(row['is_developer']),
    betaLogin: readFlag(row['beta_login_permission']),
    status: STATUS[readString(row['status'])] ?? 'unknown',
    authStatus: AUTH_STATUS[readString(row['auth_status'])] ?? 'unknown',
    permissions: {
      develop: readFlag(row['develop_permission']),
      online: readFlag(row['online_permission']),
      download: readFlag(row['download_permission'])
    }
  }
}

export function toMembersPage(data: unknown): Page<Member> {
  const body = asRecord(data)
  const items = asArray(body['data']).map((row) => toMember(asRecord(row)))
  return { items, total: readNumber(body['count'], items.length) }
}

export function toCandidate(data: unknown): MemberCandidate {
  const found = asRecord(data)
  return { nickname: readString(found['nickname']), avatarUrl: readString(found['head_img']) }
}

/** set_permission 三项一起发送。 */
export const toPermissionBody = (permissions: MemberPermissions) => ({
  develop_permission: permissions.develop,
  online_permission: permissions.online,
  download_permission: permissions.download
})
