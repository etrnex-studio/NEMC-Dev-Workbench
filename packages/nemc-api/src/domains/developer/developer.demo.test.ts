import { isOk, type Result } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { createApprovalRegistry } from '../../approval/approval'
import { createNemcClient } from '../../client'
import { routeDemoRequest, type DemoRoute } from '../../demo/demo-router'
import { createDemoRedSpots } from '../../demo/red-spots.demo'
import { getMcConstants, getUserInfo } from '../../endpoints/endpoints.gen'
import { DEVELOPER_DEMO_CLASSES, DEVELOPER_DEMO_SETTINGS, developerDemo } from './developer.demo'

/** 与演示平台的组装方式一致：站点配置与 users/me 由其他领域应答，这里按同样的数据补上。 */
function client() {
  const demo = developerDemo()
  const routes: DemoRoute[] = [
    ...createDemoRedSpots().routes,
    ...demo.routes,
    {
      method: 'GET',
      path: 'setting/common/',
      handle: ({ query }) => ({ setting: DEVELOPER_DEMO_SETTINGS[query.get('name') ?? ''] ?? {} })
    },
    {
      method: 'GET',
      path: getMcConstants.path(),
      handle: () => ({ developer_class: DEVELOPER_DEMO_CLASSES })
    },
    { method: 'GET', path: getUserInfo.path(), handle: () => ({ ...demo.userInfo() }) }
  ]
  const fetch = async (url: string, init: RequestInit = {}) => {
    const reply = await routeDemoRequest(routes, new URL(url), init)
    return new Response(JSON.stringify(reply.body), { status: 200 })
  }
  return createNemcClient({ fetch, approvals }).developer
}

const approvals = createApprovalRegistry()

function value<T>(result: Result<T>): T {
  if (!isOk(result)) throw new Error(`${result.kind}: ${result.message}`)
  return result.value
}

// 凭证的目标与路径不一致时传输层拒绝发出
const forged = { channel: 'developer', itemId: 'other', action: 'deleteMember' }

describe('开发者中心演示数据', () => {
  it('等级、等级表与运营配置', async () => {
    const dev = client()
    const own = value(await dev.ownLevel())
    expect(own).toMatchObject({ nickname: '演示开发者', classNo: 3, level: 2 })
    const steps = value(await dev.classSteps())
    expect(steps.filter((s) => s.classNo === 5)).toHaveLength(11)
    expect(steps.find((s) => s.classNo === 3)?.className).toBe('资深开发者')
    const grade = value(await dev.gradeConfig())
    expect(Object.keys(grade.contributionTitles)).toEqual(['1', '2', '3', '4', '5'])
    expect(value(await dev.levelSetting()).showPage).toBe(true)
    expect(value(await dev.memberConfig())).toMatchObject({
      authEnabled: true,
      subPermissionEnabled: true
    })
  })

  it('排行榜含本人；违规记录分页', async () => {
    const dev = client()
    const rank = value(await dev.contributionRank())
    expect(rank.items).toHaveLength(10)
    expect(rank.items.some((r) => r.nickname === '演示开发者')).toBe(true)
    const second = value(await dev.ruleBreaks({ start: 10, span: 10 }))
    expect(second.total).toBeGreaterThan(10)
    expect(second.items).toHaveLength(second.total - 10)
    const first = value(await dev.ruleBreaks({ start: 0, span: 10 }))
    expect(new Set(first.items.map((r) => r.status))).toEqual(new Set(['active', 'expired']))
  })

  it('查看信用分后红点清除', async () => {
    const dev = client()
    const notice = value(await dev.creditNotice())
    expect(notice.unread).toBe(true)
    value(await dev.markCreditViewed(notice.version))
    expect(value(await dev.creditNotice()).unread).toBe(false)
  })

  it('协作成员：覆盖各状态，添加、设置与删除', async () => {
    const dev = client()
    const before = value(await dev.members()).items
    expect(new Set(before.map((m) => m.status))).toEqual(
      new Set(['accepted', 'pending', 'rejected'])
    )
    expect(new Set(before.map((m) => m.authStatus))).toEqual(new Set(['none', 'waiting', 'done']))
    expect(value(await dev.searchMember('新成员')).nickname).toBe('新成员')
    expect(await dev.searchMember('不存在的人')).toMatchObject({
      kind: 'rejected',
      code: 'not_found'
    })
    value(await dev.addMember('新成员'))
    const added = value(await dev.members()).items.find((m) => m.nickname === '新成员')
    expect(added?.status).toBe('pending')
    const target = before.find((m) => m.status === 'accepted' && !m.core)
    value(await dev.setMemberCore(target?.uid ?? '', true))
    const after = value(await dev.members()).items
    expect(after.filter((m) => m.core).map((m) => m.uid)).toEqual([target?.uid])
    expect(await dev.removeMember(added?.uid ?? '', () => approvals.issue(forged))).toMatchObject({
      kind: 'invalid'
    })
    value(await dev.removeMember(added?.uid ?? '', (target) => approvals.issue(target)))
    expect(value(await dev.members()).total).toBe(before.length)
  })

  it('不符合子账号条件的成员返回 urs_invalid；本人核心开关写入 users/me', async () => {
    const dev = client()
    const member = value(await dev.members()).items.find((m) => m.nickname === '像素旅人')
    expect(await dev.setMemberBetaLogin(member?.uid ?? '', true)).toMatchObject({
      kind: 'rejected',
      code: 'urs_invalid'
    })
    value(
      await dev.setMemberPermissions(member?.uid ?? '', {
        develop: true,
        online: true,
        download: false
      })
    )
    const updated = value(await dev.members()).items.find((m) => m.uid === member?.uid)
    expect(updated?.permissions).toEqual({ develop: true, online: true, download: false })
    expect(value(await dev.selfCore())).toBe(false)
    value(await dev.setSelfCore(true))
    expect(value(await dev.selfCore())).toBe(true)
  })
})
