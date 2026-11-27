import type { MemberPermissions } from '../../../../shared/dto/developer'
import { invoke } from '../../ipc/invoke'

/** 开发者中心的 IPC 调用；组件只通过这里访问主进程。 */
export const developerApi = {
  overview: () => invoke('developer:overview', null),
  rank: () => invoke('developer:rank', null),
  ruleBreaks: (start: number) => invoke('developer:rule-breaks', { start, span: 10 }),
  readCredit: () => invoke('developer:read-credit', null),
  members: () => invoke('developer:members', null),
  searchMember: (nickname: string) => invoke('developer:search-member', { nickname }),
  addMember: (nickname: string) => invoke('developer:add-member', { nickname }),
  removeMember: (key: string) => invoke('developer:remove-member', { key }),
  setSelfCore: (core: boolean) => invoke('developer:set-self-core', { core }),
  setMemberCore: (key: string, core: boolean) => invoke('developer:set-member-core', { key, core }),
  setMemberDeveloper: (key: string, developer: boolean) =>
    invoke('developer:set-member-developer', { key, developer }),
  setMemberBeta: (key: string, enabled: boolean) =>
    invoke('developer:set-member-beta', { key, enabled }),
  setMemberPermissions: (key: string, permissions: MemberPermissions) =>
    invoke('developer:set-member-permissions', { key, permissions }),
  requestMemberAuth: (key: string) => invoke('developer:request-member-auth', { key }),
  openExternal: (url: string) => invoke('app:open-external', { url })
}
