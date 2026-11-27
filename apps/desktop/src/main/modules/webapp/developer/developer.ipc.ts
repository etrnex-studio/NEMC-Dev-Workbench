import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../../ipc/router'
import type { WebappContext } from '../webapp.context'
import {
  createMemberKeys,
  createMemberWrites,
  loadMembers,
  searchMember,
  type ApprovalIssuer,
  type MemberWrites
} from './developer.members'
import {
  memberBetaSchema,
  memberCoreSchema,
  memberDeveloperSchema,
  memberKeySchema,
  memberPermissionsSchema,
  nicknameSchema,
  pageSchema,
  selfCoreSchema
} from './developer.schema'
import { createDeveloperPage, type DeveloperPageService } from './developer.service'

function pageRoutes(page: DeveloperPageService): AnyRoute[] {
  return [
    defineRoute({ channel: 'developer:overview', schema: z.null(), handle: () => page.overview() }),
    defineRoute({ channel: 'developer:badge', schema: z.null(), handle: () => page.badge() }),
    defineRoute({ channel: 'developer:rank', schema: z.null(), handle: () => page.rank() }),
    defineRoute({
      channel: 'developer:rule-breaks',
      schema: pageSchema,
      handle: (query) => page.ruleBreaks(query)
    }),
    defineRoute({
      channel: 'developer:read-credit',
      schema: z.null(),
      handle: () => page.readCredit()
    })
  ]
}

function inviteRoutes(ctx: WebappContext, keyOf: (uid: string) => string): AnyRoute[] {
  return [
    defineRoute({
      channel: 'developer:members',
      schema: z.null(),
      handle: () => ctx.gate.read((c) => loadMembers(c.developer, keyOf))
    }),
    defineRoute({
      channel: 'developer:search-member',
      schema: nicknameSchema,
      // 按昵称查找是只读查询，平台用 POST 承载
      handle: ({ nickname }) => ctx.gate.read((c) => searchMember(c.developer, nickname))
    }),
    defineRoute({
      channel: 'developer:add-member',
      schema: nicknameSchema,
      handle: ({ nickname }) => ctx.gate.write('addMember', (c) => c.developer.addMember(nickname))
    }),
    defineRoute({
      channel: 'developer:set-self-core',
      schema: selfCoreSchema,
      handle: ({ core }) => ctx.gate.write('setCoreSwitch', (c) => c.developer.setSelfCore(core))
    })
  ]
}

function memberRoutes(writes: MemberWrites): AnyRoute[] {
  return [
    defineRoute({
      channel: 'developer:remove-member',
      schema: memberKeySchema,
      handle: ({ key }) => writes.remove(key)
    }),
    defineRoute({
      channel: 'developer:set-member-core',
      schema: memberCoreSchema,
      handle: ({ key, core }) => writes.setCore(key, core)
    }),
    defineRoute({
      channel: 'developer:set-member-developer',
      schema: memberDeveloperSchema,
      handle: ({ key, developer }) => writes.setDeveloper(key, developer)
    }),
    defineRoute({
      channel: 'developer:set-member-beta',
      schema: memberBetaSchema,
      handle: ({ key, enabled }) => writes.setBetaLogin(key, enabled)
    }),
    defineRoute({
      channel: 'developer:set-member-permissions',
      schema: memberPermissionsSchema,
      handle: ({ key, permissions }) => writes.setPermissions(key, permissions)
    }),
    defineRoute({
      channel: 'developer:request-member-auth',
      schema: memberKeySchema,
      handle: ({ key }) => writes.requestAuth(key)
    })
  ]
}

/**
 * 开发者中心：等级、月度贡献、信用分、协作成员的 IPC 路由。
 * 删除成员是 DELETE，传输层要求审批凭证；issue 须来自创建平台客户端时使用的同一登记处。
 */
export function developerRoutes(ctx: WebappContext, issue?: ApprovalIssuer): AnyRoute[] {
  const keyOf = createMemberKeys()
  return [
    ...pageRoutes(createDeveloperPage(ctx)),
    ...inviteRoutes(ctx, keyOf),
    ...memberRoutes(createMemberWrites(ctx, keyOf, issue))
  ]
}
