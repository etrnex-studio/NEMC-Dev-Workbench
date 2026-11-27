import { describe, expect, it } from 'vitest'
import { parseCookieHeader } from './cookie-header'
import { missingSessionCookies } from './session-cookies'

const names = (text: string): string[] => parseCookieHeader(text).cookies.map((c) => c.name)

describe('parseCookieHeader', () => {
  it('解析普通请求头，保留值中的等号', () => {
    const parsed = parseCookieHeader('A=1; B=x=y==')
    expect(parsed.cookies).toEqual([
      { name: 'A', value: '1' },
      { name: 'B', value: 'x=y==' }
    ])
    expect(parsed.invalid).toBe(0)
  })

  it('兼容 Cookie: 前缀、换行与多余空白', () => {
    expect(names('Cookie: A=1;\r\n  B=2 ;\n\nC=3')).toEqual(['A', 'B', 'C'])
    expect(names('cookie:A=1')).toEqual(['A'])
  })

  it('同名以最后一次出现为准', () => {
    expect(parseCookieHeader('A=1; A=2').cookies).toEqual([{ name: 'A', value: '2' }])
  })

  it('跳过 Set-Cookie 属性，并读出有效期', () => {
    const parsed = parseCookieHeader(
      'Set-Cookie: S=v; Domain=.example.test; Path=/; Max-Age=432000; Expires=Wed, 01 Jan 2031 00:00:00 GMT; HttpOnly; Secure; SameSite=None'
    )
    expect(parsed.cookies).toEqual([{ name: 'S', value: 'v' }])
    expect(parsed.maxAgeSeconds).toBe(432000)
    expect(parsed.expiresAt).toBe(Date.UTC(2031, 0, 1))
    expect(parsed.invalid).toBe(0)
  })

  it('统计无法识别的片段，空文本没有结果', () => {
    expect(parseCookieHeader('novalue; =x; bad name=1').invalid).toBe(3)
    expect(parseCookieHeader('  ').cookies).toEqual([])
  })
})

describe('missingSessionCookies', () => {
  it('只报告必需的会话 Cookie', () => {
    expect(missingSessionCookies(['S_INFO', 'P_INFO'])).toEqual(['NTES_SESS'])
    expect(missingSessionCookies(['NTES_SESS'])).toEqual([])
  })
})
