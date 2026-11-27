import type { DeveloperService, Member, NemcClient, OwnLevel } from '@workbench/nemc-api'
import { fail, isOk, ok } from '@workbench/shared'
import { describe, expect, it, vi } from 'vitest'
import { fakeGate, signedOut } from '../__fixtures__/gate'
import { createMemberKeys, createMemberWrites, loadMembers } from './developer.members'
import { createDeveloperPage } from './developer.service'

const OWN: OwnLevel = {
  nickname: '本人',
  classNo: 2,
  level: 3,
  totalExp: 5200,
  expFloor: 4000,
  expCeiling: 8000,
  nextClassName: '第三阶',
  upgradeAchieved: false,
  upgradeConditionHtml: '<p>上架 <b>1</b> 个作品</p>',
  contribution: { tier: 3, rank: 128, score: 76.5 },
  netgame: { tier: 1, rank: 2, score: 90, shown: true },
  contributionMonth: '2026-10',
  creditScore: 10
}

const MEMBER: Member = {
  uid: 'uid-123456',
  nickname: '甲',
  avatarUrl: 'https://example.invalid/a.png',
  core: false,
  developer: true,
  betaLogin: false,
  status: 'accepted',
  authStatus: 'done',
  permissions: { develop: true, online: false, download: false }
}

function fakeDeveloper(patch: Partial<DeveloperService> = {}): DeveloperService {
  const base: Partial<DeveloperService> = {
    ownLevel: async () => ok(OWN),
    classSteps: async () => ok([{ classNo: 2, level: 1, className: '进阶', expCeiling: 5000 }]),
    levelSetting: async () => ok({ showPage: true, tutorialUrl: 'https://example.invalid/l' }),
    gradeConfig: async () => fail('rejected', '配置缺失'),
    creditNotice: async () => ok({ unread: true, version: 3 }),
    markCreditViewed: vi.fn(async () => ok(null)),
    members: vi.fn(async () => ok({ items: [MEMBER], total: 1 })),
    memberConfig: async () => fail('unknown', '超时'),
    selfCore: async () => ok(true),
    setMemberCore: vi.fn(async () => ok(null)),
    removeMember: vi.fn(async () => ok(null))
  }
  return { ...base, ...patch } as DeveloperService
}

function context(developer: DeveloperService, options: { demo?: boolean; signedIn?: boolean }) {
  const client = { developer } as unknown as NemcClient
  const gate = fakeGate(
    options.signedIn === false ? signedOut() : ok({ client, demo: options.demo ?? true })
  )
  return { gate, deps: {} as never }
}

describe('开发者中心概览', () => {
  it('未登录时为 null', async () => {
    const page = createDeveloperPage(context(fakeDeveloper(), { signedIn: false }))
    expect(await page.overview()).toEqual(ok(null))
    expect(await page.badge()).toEqual(ok({ visible: false, creditUnread: false }))
  })

  it('等级、能力贡献与信用分；配置读取失败时没有称号', async () => {
    const result = await createDeveloperPage(context(fakeDeveloper(), {})).overview()
    expect(result).toMatchObject({
      kind: 'ok',
      value: {
        demo: true,
        appealUrl: '',
        nickname: '本人',
        level: { title: '进阶lv.3', percent: 30, next: { condition: '上架 1 个作品' } },
        // 网络游戏指数更高时副标题取网络游戏档位
        contribution: { tier: 3, tabTier: 1, month: { year: '2026', month: '10' }, title: null },
        credit: { score: 10, unread: true }
      }
    })
  })

  it('真实账号的申诉链接指向网页端问题反馈页', async () => {
    const result = await createDeveloperPage(context(fakeDeveloper(), { demo: false })).overview()
    expect(isOk(result) && result.value?.appealUrl).toMatch(/#\/feedbackModal\?target=browser$/)
  })

  it('有红点时才清除；真实账号同样发出', async () => {
    const developer = fakeDeveloper()
    expect(await createDeveloperPage(context(developer, {})).readCredit()).toEqual(ok(null))
    expect(developer.markCreditViewed).toHaveBeenCalledWith(3)
    const real = fakeDeveloper()
    expect(await createDeveloperPage(context(real, { demo: false })).readCredit()).toEqual(ok(null))
    expect(real.markCreditViewed).toHaveBeenCalledWith(3)
  })
})

describe('协作成员', () => {
  const keyOf = createMemberKeys(new Uint8Array(16))

  it('界面拿到的成员标识不含平台用户 ID；非平台域名的头像被过滤', async () => {
    const view = await loadMembers(fakeDeveloper(), keyOf)
    expect(view.kind).toBe('ok')
    const text = JSON.stringify(view)
    expect(text).not.toContain('uid-123456')
    expect(text).not.toContain('example.invalid')
    expect(view).toMatchObject({
      value: { selfCore: true, count: 1, config: { authEnabled: false } }
    })
  })

  it('按标识找到成员后发出写请求；找不到时不发出', async () => {
    const developer = fakeDeveloper()
    const writes = createMemberWrites(context(developer, {}), keyOf, undefined)
    expect(await writes.setCore(keyOf(MEMBER.uid), true)).toEqual(ok(null))
    expect(developer.setMemberCore).toHaveBeenCalledWith(MEMBER.uid, true)
    expect(await writes.setCore('unknown', true)).toMatchObject({ code: 'member_missing' })
    expect(developer.setMemberCore).toHaveBeenCalledTimes(1)
  })

  it('删除成员需要审批凭证登记处', async () => {
    const developer = fakeDeveloper()
    const key = keyOf(MEMBER.uid)
    const missing = createMemberWrites(context(developer, {}), keyOf, undefined)
    expect(await missing.remove(key)).toMatchObject({ code: 'approval_unavailable' })
    const issue = vi.fn()
    const writes = createMemberWrites(context(developer, {}), keyOf, issue)
    expect(await writes.remove(key)).toEqual(ok(null))
    expect(developer.removeMember).toHaveBeenCalledWith(MEMBER.uid, issue)
  })
})
