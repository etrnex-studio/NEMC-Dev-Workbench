import { describe, expect, it } from 'vitest'
import {
  toClassSteps,
  toCreditNotice,
  toGradeConfig,
  toLevelSetting,
  toOwnLevel,
  toRankPage,
  toRuleBreakPage
} from './developer.mapper'
import { toCandidate, toMemberConfig, toMembersPage, toPermissionBody } from './members.mapper'

describe('开发者等级', () => {
  it('读取等级、能力贡献与信用分；本人昵称取 nickname 而不是 nickName', () => {
    const own = toOwnLevel({
      nickname: '本人',
      nickName: '另一个名字',
      current_class: '2',
      current_level: 3,
      total_exp: 5200,
      exp_floor: 4000,
      exp_ceiling: 8000,
      next_class_name: '第三阶',
      upgrade_class_achieve: 1,
      upgrade_class_condition: '<p>任务</p>',
      contribution_class: 3,
      contribution_rank: 128,
      contribution_score: 76.5,
      contribution_month: '2026-10',
      netgame_show_enable: true,
      contribution_netgame_class: 1,
      contribution_netgame_score: 99,
      credit_score: 10
    })
    expect(own).toMatchObject({
      nickname: '本人',
      classNo: 2,
      level: 3,
      totalExp: 5200,
      upgradeAchieved: true,
      contribution: { tier: 3, rank: 128, score: 76.5 },
      netgame: { tier: 1, score: 99, shown: true },
      contributionMonth: '2026-10',
      creditScore: 10
    })
  })

  it('缺少能力贡献档位时为 -1', () => {
    expect(toOwnLevel({}).contribution.tier).toBe(-1)
  })

  it('等级设置与等级表', () => {
    expect(toLevelSetting({ new_level_show_page: true, new_level_tutorial_url: 'u' })).toEqual({
      showPage: true,
      tutorialUrl: 'u'
    })
    const steps = toClassSteps({
      developer_class: [
        { class: 2, level: 1, class_name: '二', exp_ceiling: 50 },
        { class: 1, level: 2, class_name: '一', exp_ceiling: 20 },
        { class: 1, level: 1, class_name: '一', exp_ceiling: 10 }
      ]
    })
    expect(steps.map((s) => [s.classNo, s.level, s.expCeiling])).toEqual([
      [1, 1, 10],
      [1, 2, 20],
      [2, 1, 50]
    ])
  })

  it('grade_config 的称号是 JSON 字符串；无法解析时没有称号', () => {
    const config = toGradeConfig({
      base_grade_rule: '<p>规则</p>',
      monthly_capacity_contribution: '{"1":{"name":"称号一","description":"描述一"}}',
      credit_score: '<p>信用</p>'
    })
    expect(config.contributionTitles['1']).toEqual({ name: '称号一', description: '描述一' })
    expect(config.creditRuleHtml).toBe('<p>信用</p>')
    expect(toGradeConfig({ monthly_capacity_contribution: '{' }).contributionTitles).toEqual({})
  })
})

describe('排行榜与信用分', () => {
  it('排行榜行与总数', () => {
    const page = toRankPage({
      count: 1,
      data: [{ rank: 2, nickname: '甲', head_img: 'h', contribution_score: 90.1 }]
    })
    expect(page).toEqual({
      items: [{ rank: 2, nickname: '甲', avatarUrl: 'h', score: 90.1 }],
      total: 1
    })
  })

  it('违规状态 active 与 expire', () => {
    const page = toRuleBreakPage({
      count: 3,
      data: [
        { date: '2026-11-01', rule_break_class: 'B级违规', status: 'active' },
        { status: 'expire' },
        { status: 'other' }
      ]
    })
    expect(page.items.map((r) => r.status)).toEqual(['active', 'expired', 'unknown'])
    expect(page.items[0]).toMatchObject({ date: '2026-11-01', levelName: 'B级违规' })
  })

  it('红点：两个键都存在且不相等时为未读，兼容非纯数字与数字格式归一化', () => {
    const spot = (v?: number | string, p?: number | string) =>
      toCreditNotice({ CREDIT_POINT_CONFIG_VERSION: v, CREDIT_POINT_PAGE_VIEW: p })
    expect(spot(3, 2)).toEqual({ unread: true, version: 3 })
    expect(spot(3, 3).unread).toBe(false)
    expect(spot('3.0', 3)).toEqual({ unread: false, version: 3 })
    expect(spot(' 3 ', '3')).toEqual({ unread: false, version: 3 })
    expect(spot('1.0.2', '1.0.1')).toEqual({ unread: true, version: '1.0.2' })
    expect(spot('1.0.2', '1.0.2')).toEqual({ unread: false, version: '1.0.2' })
    expect(spot(3).unread).toBe(false)
    expect(spot(undefined, 2).unread).toBe(false)
  })
})

describe('协作成员', () => {
  it('成员行只含昵称、头像、角色、权限与状态', () => {
    const page = toMembersPage({
      count: 2,
      data: [
        {
          uid: 'u1',
          nickname: '甲',
          head_img: 'a',
          urs: 'member@example.invalid',
          mobile: '13800000000',
          real_name: '某某',
          is_core: 1,
          is_developer: true,
          beta_login_permission: 'true',
          status: 'accept',
          auth_status: 'already_auth',
          develop_permission: true,
          online_permission: false,
          download_permission: 1
        },
        { uid: 'u2', is_core: false, status: 'init', auth_status: 'not_auth' }
      ]
    })
    const [first, second] = page.items
    expect(first).toEqual({
      uid: 'u1',
      nickname: '甲',
      avatarUrl: 'a',
      core: true,
      developer: true,
      betaLogin: true,
      status: 'accepted',
      authStatus: 'done',
      permissions: { develop: true, online: false, download: true }
    })
    expect(JSON.stringify(page)).not.toMatch(/example\.invalid|13800000000|某某/)
    expect(second).toMatchObject({ core: false, status: 'pending', authStatus: 'none' })
    expect(page.total).toBe(2)
  })

  it('成员页配置：替换实名期限占位符，读取细分权限开关', () => {
    const config = toMemberConfig(
      {
        auth_final_text: '请在{{时间}}前完成',
        auth_final_time: '2026-12-31',
        auth_switch: '0',
        addMember: '<p>说明</p>'
      },
      { dev_sub_account_permission_enable: '1' }
    )
    expect(config).toMatchObject({
      authDeadline: '请在2026-12-31前完成',
      authEnabled: false,
      guideHtml: '<p>说明</p>',
      subPermissionEnabled: true
    })
    expect(toMemberConfig({}, undefined).subPermissionEnabled).toBe(false)
  })

  it('搜索结果与权限请求体', () => {
    expect(toCandidate({ nickname: '乙', head_img: 'b', urs: 'x' })).toEqual({
      nickname: '乙',
      avatarUrl: 'b'
    })
    expect(toPermissionBody({ develop: true, online: false, download: true })).toEqual({
      develop_permission: true,
      online_permission: false,
      download_permission: true
    })
  })
})
