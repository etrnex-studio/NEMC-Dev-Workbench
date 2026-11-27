import { describe, expect, it } from 'vitest'
import { createApprovalRegistry } from '../approval/approval'
import { createMockFetch, jsonResponse } from '../testing'
import { createTransport } from '../transport/transport'
import { createFilepicker } from './filepicker'

const BASE = 'https://api.example.test/'

/** 令牌请求走业务 API，上传请求走文件服务；respond 只处理上传请求。 */
function setup(upload: () => Response, token: unknown = { token: 't-1' }) {
  const mock = createMockFetch((url) =>
    url.toString().startsWith(BASE) ? jsonResponse({ status: 'ok', data: token }) : upload()
  )
  const approvals = createApprovalRegistry(() => 'nonce')
  const transport = createTransport({ fetch: mock.fetch, baseUrl: BASE, approvals })
  const picker = createFilepicker(transport, mock.fetch)
  const file = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' })
  return {
    mock,
    upload: () => picker.upload(file, { fileType: 'image', secure: false, fileName: 'a.png' })
  }
}

describe('filepicker 上传', () => {
  it('上传请求不带 Cookie，表单含 fpfile 与 Authorization', async () => {
    const { mock, upload } = setup(() => jsonResponse({ url: 'https://x.163.com/a.png', fsize: 3 }))
    expect(await upload()).toMatchObject({ kind: 'ok', value: { url: 'https://x.163.com/a.png' } })
    const sent = mock.calls[1]
    expect(sent?.init?.credentials).toBe('omit')
    const form = sent?.init?.body as FormData
    expect(form.get('Authorization')).toBe('t-1')
    expect(form.get('fpfile')).toBeInstanceOf(Blob)
  })

  it('文件服务返回 4xx 时为 rejected，并带状态码与内容类型', async () => {
    const { upload } = setup(
      () =>
        new Response('<html>forbidden</html>', {
          status: 403,
          headers: { 'content-type': 'text/html' }
        })
    )
    expect(await upload()).toEqual({
      kind: 'rejected',
      message: '文件服务拒绝了上传（HTTP 403，text/html）',
      code: 'HTTP_403'
    })
  })

  it('返回无法解析的正文时为 unknown，说明里有状态码；没有令牌时不发出上传', async () => {
    const odd = setup(
      () => new Response('ok', { status: 200, headers: { 'content-type': 'text/plain' } })
    )
    expect(await odd.upload()).toMatchObject({
      kind: 'unknown',
      code: 'upload_unparsable',
      message: expect.stringContaining('HTTP 200，text/plain')
    })
    const empty = setup(() => jsonResponse({ url: 'x' }), {})
    expect(await empty.upload()).toMatchObject({ kind: 'rejected', code: 'no_token' })
    expect(empty.mock.calls).toHaveLength(1)
  })
})
