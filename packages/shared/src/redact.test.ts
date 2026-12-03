import { describe, expect, it } from 'vitest'
import { REDACTED, redactHeaders, redactSecrets, redactText, redactUrl } from './redact'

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

  it('替换常见 API 密钥与环境变量令牌', () => {
    expect(redactText('openai sk-1234567890abcdef1234')).toBe(`openai ${REDACTED}`)
    expect(redactText('claude sk-ant-api03-1234567890abcdef')).toBe(`claude ${REDACTED}`)
    expect(redactText('google AIzaSyD1234567890abcdef12345')).toBe(`google ${REDACTED}`)
    expect(redactText('aws AKIAIOSFODNN7EXAMPLE')).toBe(`aws ${REDACTED}`)
    expect(redactText('api_key=abc12345 MCWB_MCP_TOKEN=tok1 NEMC_MCP_TOKEN: tok2')).toBe(
      `api_key=${REDACTED} MCWB_MCP_TOKEN=${REDACTED} NEMC_MCP_TOKEN: ${REDACTED}`
    )
    expect(redactText('task-1234567890abcdef1234')).toBe('task-1234567890abcdef1234')
  })
})

describe('redactSecrets', () => {
  it('先做常规脱敏，再替换长度不少于 8 的精确密钥', () => {
    const out = redactSecrets('Cookie: a=1\nkey=my-custom-secret-value short=1234567', [
      'my-custom-secret-value',
      '1234567',
      ''
    ])
    expect(out).toBe(`Cookie: ${REDACTED}\nkey=[REDACTED] short=1234567`)
  })

  it('优先替换较长密钥避免残留片段，并支持正则特殊字符', () => {
    const out = redactSecrets('val=secret+1234$extra and secret+1234', [
      'secret+1234',
      'secret+1234$extra'
    ])
    expect(out).toBe('val=[REDACTED] and [REDACTED]')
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
