import { describe, expect, it } from 'vitest'
import { credentialOf, decodeCredential, encodeCredential, needsRefresh } from './github.credential'

describe('GitHub 凭据', () => {
  it('早先保存的纯字符串令牌读作不过期的凭据', () => {
    expect(decodeCredential('gho_x')).toEqual({
      token: 'gho_x',
      refreshToken: null,
      expiresAt: null,
      refreshExpiresAt: null
    })
    expect(decodeCredential('{broken')).toBeNull()
  })

  it('过期前 5 分钟内需要换新；不过期的令牌从不换', () => {
    const c = credentialOf(
      { token: 't', scopes: [], refreshToken: 'r', expiresIn: 28800, refreshExpiresIn: 15897600 },
      0
    )
    expect(decodeCredential(encodeCredential(c))).toEqual(c)
    expect(needsRefresh(c, 28800_000 - 6 * 60_000)).toBe(false)
    expect(needsRefresh(c, 28800_000 - 4 * 60_000)).toBe(true)
    expect(needsRefresh({ ...c, refreshToken: null, expiresAt: null }, Infinity)).toBe(false)
  })
})
