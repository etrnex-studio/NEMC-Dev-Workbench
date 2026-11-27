import { describe, expect, it } from 'vitest'
import { createApprovalRegistry } from '../../approval/approval'
import { createMockFetch, jsonResponse } from '../../testing'
import { createTransport } from '../../transport/transport'
import me from './__fixtures__/me.json'
import { toPlatformAccount } from './identity.mapper'
import { createIdentityService } from './identity.service'

function identityWith(body: unknown) {
  const mock = createMockFetch(() => jsonResponse(body))
  const transport = createTransport({
    fetch: mock.fetch,
    baseUrl: 'https://api.example.test/',
    approvals: createApprovalRegistry()
  })
  return { mock, identity: createIdentityService(transport) }
}

describe('identity.me', () => {
  it('成功时映射为语义模型，忽略未知字段', async () => {
    const { mock, identity } = identityWith(me)
    expect(await identity.me()).toEqual({
      kind: 'ok',
      value: {
        kind: 'active',
        account: {
          userId: '10001',
          nickname: '示例开发者',
          channel: 'domestic',
          subDeveloper: false
        }
      }
    })
    expect(mock.calls[0]?.url.pathname).toBe('/users/me')
    expect(mock.calls[0]?.init.method).toBe('GET')
  })

  it('no_login 返回 unauthenticated', async () => {
    const { identity } = identityWith({ status: 'no_login', msg: '未登录' })
    expect((await identity.me()).kind).toBe('unauthenticated')
  })

  it('特殊业务状态映射为受限原因，其他拒绝原样返回', async () => {
    const notRegistered = identityWith({ status: 'not_registered', msg: '' })
    expect(await notRegistered.identity.me()).toEqual({
      kind: 'ok',
      value: { kind: 'restricted', restriction: 'notRegistered' }
    })
    const other = identityWith({ status: 'busy', msg: '稍后再试' })
    expect(await other.identity.me()).toMatchObject({ kind: 'rejected', code: 'busy' })
  })

  it('子开发者账号受限，并带上账号信息', async () => {
    const { identity } = identityWith({ ...me, data: { ...me.data, is_sub_developer: true } })
    expect(await identity.me()).toMatchObject({
      kind: 'ok',
      value: { kind: 'restricted', restriction: 'subDeveloper', account: { userId: '10001' } }
    })
  })

  it('缺少 user_id 时视为结果未知', async () => {
    const { identity } = identityWith({ status: 'ok', data: { nickname: 'x' } })
    expect(await identity.me()).toMatchObject({ kind: 'unknown', code: 'identity_incomplete' })
  })
})

describe('toPlatformAccount', () => {
  it('兼容数字 ID 与 1/"1" 形式的布尔字段', () => {
    expect(toPlatformAccount({ user_id: 42, is_oversea: 1, is_sub_developer: '0' })).toEqual({
      userId: '42',
      nickname: '',
      channel: 'overseas',
      subDeveloper: false
    })
    expect(toPlatformAccount([])).toBeUndefined()
    expect(toPlatformAccount({ user_id: '  ' })).toBeUndefined()
  })
})
