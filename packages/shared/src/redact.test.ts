import { describe, expect, it } from 'vitest'
import { REDACTED, redactHeaders, redactText, redactUrl } from './redact'

describe('redactText', () => {
  it('整行替换 Cookie 头，不论其中有哪些 Cookie', () => {
    expect(redactText('Cookie: NTES_SESS=abc123; unknown=1\nAccept: */*')).toBe(
      `Cookie: ${REDACTED}\nAccept: */*`
    )
    expect(redactText('set-cookie:NTES_SESS=new; Max-Age=432000')).toBe(`set-cookie:${REDACTED}`)
  })

  it('替换散落在文本中的会话 Cookie 值', () => {
    expect(redactText('会话 NTES_SESS=abc123 已刷新')).toBe(`会话 NTES_SESS=${REDACTED} 已刷新`)
  })

  it('替换 JSON 与表单中的令牌和签名字段', () => {
    expect(redactText('{"token":"t-1","sign":"s-2","name":"ok"}')).toBe(
      `{"token":"${REDACTED}","sign":"${REDACTED}","name":"ok"}`
    )
    expect(redactText('Authorization=abc&file=1')).toBe(`Authorization=${REDACTED}&file=1`)
    expect(redactText('Authorization: Bearer secret_jwt_token_123')).toBe(
      `Authorization: ${REDACTED}`
    )
    expect(redactText('Basic dXNlcjpwYXNz==')).toBe(`Basic ${REDACTED}`)
    expect(redactText('token leak gho_1234567890abcdef and github_pat_abc_XYZ')).toBe(
      `token leak ${REDACTED} and ${REDACTED}`
    )
  })
})

describe('redactHeaders', () => {
  it('只脱敏敏感请求头，且不修改入参', () => {
    const input = { Cookie: 'a=b', Accept: 'application/json', 'X-Ntes-Signature': 'sig' }
    const out = redactHeaders(input)
    expect(out).toEqual({
      Cookie: REDACTED,
      Accept: 'application/json',
      'X-Ntes-Signature': REDACTED
    })
    expect(input.Cookie).toBe('a=b')
  })
})

describe('redactUrl', () => {
  it('保留路径，查询参数只保留键名', () => {
    expect(
      redactUrl('https://example.com/filepicker/file_token?file_type=zip_package&secure=1')
    ).toBe(`https://example.com/filepicker/file_token?file_type=${REDACTED}&secure=${REDACTED}`)
  })

  it('无法解析时整体脱敏', () => {
    expect(redactUrl('not a url')).toBe(REDACTED)
  })
})
