import { describe, expect, it } from 'vitest'
import { accountFallback, navOwner } from './nav'

describe('navOwner', () => {
  it('子页面归属到侧栏入口', () => {
    expect(navOwner('listingGoodsEdit')).toBe('listing')
    expect(navOwner('analyticsItem')).toBe('analytics')
    expect(navOwner('support')).toBe('messages')
    expect(navOwner('home')).toBe('home')
  })
})

describe('accountFallback', () => {
  it('网页端功能的子页面回到所属的列表页；上架与资源管理回到所在的三级标签', () => {
    expect(accountFallback('listingEdit', 'listing')).toBe('listing')
    expect(accountFallback('listingPush', 'listing')).toBe('listing')
    expect(accountFallback('listingComboDetail', 'listingCombos')).toBe('listingCombos')
    expect(accountFallback('listingLobbyGoods', 'listingLobby')).toBe('listingLobby')
    expect(accountFallback('analyticsItem')).toBe('analytics')
    expect(accountFallback('incentiveDetail')).toBe('incentive')
  })

  it('列表页本身与本地功能的子页面不离开', () => {
    expect(accountFallback('listing', 'listing')).toBeNull()
    expect(accountFallback('listingPersona', 'listingPersona')).toBeNull()
    expect(accountFallback('analytics')).toBeNull()
    expect(accountFallback('projectDetail')).toBeNull()
    expect(accountFallback('support')).toBeNull()
    expect(accountFallback('settings')).toBeNull()
  })
})
