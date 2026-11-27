import { describe, expect, it } from 'vitest'
import { developerLevelText, toAccountProfile } from './profile.mapper'

const consts = {
  developer_class: [
    { class: 2, class_name: '进阶开发者', level: 1 },
    { class: 3, class_name: '资深开发者', level: 1 },
    { class: 3, class_name: '资深开发者', level: 2 }
  ]
}

describe('开发者等级', () => {
  it('取 class 相同的第一项名称，拼上 lv.等级', () => {
    expect(developerLevelText({ current_class: 3, current_level: 2 }, consts)).toBe(
      '资深开发者lv.2'
    )
  })

  it('没有等级或找不到名称时为空', () => {
    expect(developerLevelText({}, consts)).toBe('')
    expect(developerLevelText({ current_class: 9, current_level: 1 }, consts)).toBe('')
  })
})

describe('个人信息', () => {
  const me = {
    nickname: '开发者',
    role: 1,
    urs: 'dev@example.invalid',
    real_name: '某某',
    mobile: '13800000000',
    qq: '10000',
    card_no: '6222000000000000',
    bank: '某银行',
    provider_name: '某某',
    pay_type: 'individual_withhold',
    bind_player: { nickname: '玩家' },
    promotion_banner_user_info: { deposit: 500 },
    income: '12.5',
    unextract_income: 3
  }

  it('只映射可展示字段，人身信息一律不出现', () => {
    const profile = toAccountProfile({
      me,
      author: { head_img: 'https://x.163.com/a.png', status: 'accept', content: '<p>简介</p>' },
      levelSetting: { new_level_show_page: true },
      level: { current_class: 2, current_level: 1 },
      consts
    })
    expect(profile).toMatchObject({
      nickname: '开发者',
      role: 'developer',
      avatarUrl: 'https://x.163.com/a.png',
      avatarReview: 'accepted',
      playerNickname: '玩家',
      deposit: 500,
      income: 12.5,
      newLevelSystem: true,
      developerLevel: '进阶开发者lv.1'
    })
    const text = JSON.stringify(profile)
    for (const secret of [
      'dev@example.invalid',
      '某某',
      '13800000000',
      '10000',
      '6222000000000000',
      '某银行',
      'individual_withhold'
    ])
      expect(text).not.toContain(secret)
  })

  it('附加接口缺失时取默认值', () => {
    const profile = toAccountProfile({
      me,
      author: undefined,
      levelSetting: undefined,
      level: undefined,
      consts: undefined
    })
    expect(profile.avatarUrl).toBe('')
    expect(profile.newLevelSystem).toBe(false)
    expect(profile.developerLevel).toBe('')
  })
})
