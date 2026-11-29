import { isOk } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { createApprovalRegistry } from '../approval/approval'
import { endpoints } from '../endpoints/endpoints.gen'
import { createMockFetch, jsonResponse } from '../testing'
import { createTransport, type FetchLike } from './transport'

const BASE = 'https://api.example.test/'

function setup(respond: Parameters<typeof createMockFetch>[0], timeoutMs?: number) {
  const mock = createMockFetch(respond)
  const approvals = createApprovalRegistry(() => 'nonce')
  const transport = createTransport({ fetch: mock.fetch, baseUrl: BASE, approvals, timeoutMs })
  return { mock, approvals, transport }
}

describe('createTransport', () => {
  it('status=ok 时返回 data，并拼接查询参数', async () => {
    const { mock, transport } = setup(() => jsonResponse({ status: 'ok', data: { id: 1 } }))
    const result = await transport.request({
      method: 'GET',
      path: '/items/x',
      query: { start: 0, q: undefined }
    })
    expect(result).toEqual({ kind: 'ok', value: { id: 1 } })
    expect(mock.calls[0]?.url.toString()).toBe(`${BASE}items/x?start=0`)
  })

  it('no_login 映射为 unauthenticated，其他状态映射为 rejected', async () => {
    const noLogin = setup(() => jsonResponse({ status: 'no_login', msg: '未登录' }))
    expect((await noLogin.transport.request({ method: 'GET', path: 'users/me' })).kind).toBe(
      'unauthenticated'
    )

    const rejected = setup(() => jsonResponse({ status: 'fail', msg: '名称重复' }))
    expect(await rejected.transport.request({ method: 'GET', path: 'a' })).toEqual({
      kind: 'rejected',
      message: '名称重复',
      code: 'fail'
    })

    // 参数错误：带上平台给出的第一项字段原因，便于定位
    const params = setup(() =>
      jsonResponse({ status: 'params error', msg: '', errors: { game_type: ['Unknown field.'] } })
    )
    expect(await params.transport.request({ method: 'GET', path: 'a' })).toMatchObject({
      kind: 'rejected',
      message: '平台返回状态 params error（字段 game_type：Unknown field.）',
      code: 'params error'
    })
  })

  it('5xx、无法解析的正文、超时都归为 unknown，4xx 归为 rejected', async () => {
    const server = setup(() => new Response('oops', { status: 502 }))
    expect((await server.transport.request({ method: 'GET', path: 'a' })).kind).toBe('unknown')

    const garbage = setup(() => new Response('<html>', { status: 200 }))
    expect((await garbage.transport.request({ method: 'GET', path: 'a' })).kind).toBe('unknown')

    const client = setup(() => new Response('', { status: 404 }))
    expect((await client.transport.request({ method: 'GET', path: 'a' })).kind).toBe('rejected')

    const hang: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) =>
        init.signal?.addEventListener('abort', () => reject(init.signal?.reason))
      )
    const slow = createTransport({
      fetch: hang,
      baseUrl: BASE,
      approvals: createApprovalRegistry(),
      timeoutMs: 10
    })
    expect(await slow.request({ method: 'GET', path: 'a' })).toEqual({
      kind: 'unknown',
      message: '请求超时，结果未知'
    })

    const ac = new AbortController()
    const controlled = createTransport({
      fetch: hang,
      baseUrl: BASE,
      approvals: createApprovalRegistry(),
      timeoutMs: 60_000
    })
    const pending = controlled.request({ method: 'GET', path: 'a', signal: ac.signal })
    ac.abort(new DOMException('cancelled', 'AbortError'))
    expect(await pending).toEqual({ kind: 'unknown', message: '网络异常，结果未知' })
  })

  it('拒绝绝对地址，不发出请求', async () => {
    const { mock, transport } = setup(() => jsonResponse({ status: 'ok' }))
    const result = await transport.request({ method: 'GET', path: 'https://evil.test/steal' })
    expect(result.kind).toBe('invalid')
    expect(mock.calls).toHaveLength(0)
  })

  it('stream 返回未读取的文件响应；业务包络与 HTTP 错误按 request 的规则失败', async () => {
    const file = setup(
      () => new Response(new Uint8Array([0x50, 0x4b]), { headers: { 'content-type': 'x/zip' } })
    )
    const result = await file.transport.stream({ path: 'items/pe/1/download_res_url' })
    expect(result.kind).toBe('ok')
    if (isOk(result)) expect(result.value.bodyUsed).toBe(false)
    expect(file.mock.calls[0]?.url.toString()).toBe(`${BASE}items/pe/1/download_res_url`)
    const refused = setup(() => jsonResponse({ status: 'fail', msg: '没有权限' }))
    expect(await refused.transport.stream({ path: 'x' })).toMatchObject({
      kind: 'rejected',
      message: '没有权限'
    })
    const okJson = setup(() => jsonResponse({ status: 'ok', data: {} }))
    expect((await okJson.transport.stream({ path: 'x' })).kind).toBe('unknown')
    const missing = setup(() => new Response('', { status: 404 }))
    expect(await missing.transport.stream({ path: 'x' })).toMatchObject({ code: 'HTTP_404' })
    expect((await missing.transport.stream({ path: '//evil.test/x' })).kind).toBe('invalid')
  })
})

describe('审核类请求门禁', () => {
  const path = 'items/categories/pe/4668/apply_review'
  const target = { channel: 'pe', itemId: '4668', action: 'apply_review' }

  it('缺少凭证时不发出请求', async () => {
    const { mock, transport } = setup(() => jsonResponse({ status: 'ok' }))
    expect((await transport.request({ method: 'PUT', path })).kind).toBe('invalid')
    expect(
      (await transport.request({ method: 'DELETE', path: 'items/categories/pe/4668' })).kind
    ).toBe('invalid')
    expect(mock.calls).toHaveLength(0)
  })

  it('凭证只能使用一次，且必须与路径中的组件和动作一致', async () => {
    const { mock, approvals, transport } = setup(() => jsonResponse({ status: 'ok', data: null }))
    const token = approvals.issue(target)
    expect(
      (await transport.request({ method: 'PUT', path, approval: { token, target } })).kind
    ).toBe('ok')
    expect(
      (await transport.request({ method: 'PUT', path, approval: { token, target } })).kind
    ).toBe('invalid')

    const other = approvals.issue({ ...target, itemId: '9999' })
    const mismatch = await transport.request({
      method: 'PUT',
      path,
      approval: { token: other, target: { ...target, itemId: '9999' } }
    })
    expect(mismatch.kind).toBe('invalid')
    expect(mock.calls).toHaveLength(1)
  })

  it('组件 ID 在请求体中的动作按 item_id 核对', async () => {
    const { mock, approvals, transport } = setup(() => jsonResponse({ status: 'ok', data: null }))
    const perf = { channel: 'pe', itemId: '4668', action: 'apply-exempt-perf-review' }
    const request = (itemId: string) => ({
      method: 'POST' as const,
      path: 'items/apply-exempt-perf-review',
      body: { category: 'pe', item_id: itemId, reason: 'x' },
      approval: { token: approvals.issue(perf), target: perf }
    })
    expect((await transport.request(request('9999'))).kind).toBe('invalid')
    expect((await transport.request(request('4668'))).kind).toBe('ok')
    expect(mock.calls).toHaveLength(1)
  })

  it('伪造的同形凭证无法通过', async () => {
    const { mock, transport } = setup(() => jsonResponse({ status: 'ok' }))
    const forged = { ...target, nonce: 'nonce' }
    expect(
      (await transport.request({ method: 'PUT', path, approval: { token: forged, target } })).kind
    ).toBe('invalid')
    expect(mock.calls).toHaveLength(0)
  })

  it('凭证渠道不匹配以及大厅删除/橱窗提交端点缺少凭证时均拒绝发出', async () => {
    const { mock, approvals, transport } = setup(() => jsonResponse({ status: 'ok', data: null }))
    const wrongChannel = { channel: 'pe', itemId: '4668', action: 'delete' }
    expect(
      (
        await transport.request({
          method: 'DELETE',
          path: 'items/categories/pe_persona/4668',
          approval: { token: approvals.issue(wrongChannel), target: wrongChannel }
        })
      ).kind
    ).toBe('invalid')
    expect(
      (await transport.request({ method: 'POST', path: 'goods/pe/9001/delete_good' })).kind
    ).toBe('invalid')
    expect(
      (await transport.request({ method: 'POST', path: 'goods/pe/9001/show-window/submit' })).kind
    ).toBe('invalid')
    expect(mock.calls).toHaveLength(0)
  })
})

describe('审核门禁按最终地址判断', () => {
  const ok = () => jsonResponse({ status: 'ok', data: null })

  it.each([
    ['片段', 'items/categories/pe/4668/urgent-admin#/update'],
    ['查询串', 'items/categories/pe/4668/apply_review?next=/update'],
    ['点段', 'items/categories/pe/4668/apply_review/x/..'],
    ['编码的点段', 'items/categories/pe/4668/online/x/%2E%2e']
  ])('%s无法把审核动作伪装成普通写操作', async (_, disguised) => {
    const { mock, transport } = setup(ok)
    expect((await transport.request({ method: 'PUT', path: disguised })).kind).toBe('invalid')
    expect(mock.calls).toHaveLength(0)
  })

  it('凭证核对的是丢掉片段后的真实端点', async () => {
    const { mock, approvals, transport } = setup(ok)
    const urgent = { channel: 'pe', itemId: '4668', action: 'urgent-admin' }
    const result = await transport.request({
      method: 'PUT',
      path: 'items/categories/pe/4668/urgent-admin#/update',
      approval: { token: approvals.issue(urgent), target: urgent }
    })
    expect(result.kind).toBe('ok')
    expect(mock.calls[0]?.url.toString()).toBe(`${BASE}items/categories/pe/4668/urgent-admin`)
  })

  it('编码的斜杠与反斜杠一律拒绝，不发出请求', async () => {
    const { mock, transport } = setup(ok)
    for (const path of ['items/categories/pe/4668%2Furgent', 'items/x%5Curgent/update']) {
      expect(await transport.request({ method: 'POST', path })).toMatchObject({
        kind: 'invalid',
        code: 'unsafe_path'
      })
    }
    expect((await transport.download({ path: 'items/1%2f..%2fx' })).kind).toBe('invalid')
    expect(mock.calls).toHaveLength(0)
  })

  it('越出基址路径或换了协议的地址一律拒绝', async () => {
    const mock = createMockFetch(ok)
    const transport = createTransport({
      fetch: mock.fetch,
      baseUrl: 'https://api.example.test/api/',
      approvals: createApprovalRegistry()
    })
    for (const path of ['../admin/x', 'items/../../x', 'http:evil.test/x', 'javascript:alert(1)']) {
      expect((await transport.request({ method: 'GET', path })).kind).toBe('invalid')
    }
    expect((await transport.stream({ path: '../x' })).kind).toBe('invalid')
    expect(mock.calls).toHaveLength(0)
  })

  it('生成的端点把参数编码成一个路径段，带斜杠的 ID 不会改变端点', async () => {
    const { mock, transport } = setup(ok)
    const path = endpoints.postCategory.path('pe', '4668/urgent-admin#')
    expect(path).toBe('items/categories/pe/4668%2Furgent-admin%23/update')
    expect(await transport.request({ method: 'POST', path })).toMatchObject({ code: 'unsafe_path' })
    expect(mock.calls).toHaveLength(0)
  })
})
