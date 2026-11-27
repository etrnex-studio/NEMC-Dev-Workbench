import { describe, expect, it } from 'vitest'
import { isLoginNavigationAllowed } from './login-navigation'

describe('isLoginNavigationAllowed', () => {
  it('允许平台与通行证域名', () => {
    expect(isLoginNavigationAllowed('https://mcdev.webapp.163.com/#/login')).toBe(true)
    expect(isLoginNavigationAllowed('https://dl.reg.163.com/webzj/index.html')).toBe(true)
    expect(isLoginNavigationAllowed('https://passport-sym3.netease.com/x')).toBe(true)
  })

  it('拒绝非 https、相似域名、带凭据与无法解析的地址', () => {
    expect(isLoginNavigationAllowed('http://mcdev.webapp.163.com/')).toBe(false)
    expect(isLoginNavigationAllowed('https://evil163.com/')).toBe(false)
    expect(isLoginNavigationAllowed('https://163.com.evil.test/')).toBe(false)
    expect(isLoginNavigationAllowed('https://user:pass@mcdev.webapp.163.com/')).toBe(false)
    expect(isLoginNavigationAllowed('javascript:alert(1)')).toBe(false)
    expect(isLoginNavigationAllowed('not a url')).toBe(false)
  })
})
