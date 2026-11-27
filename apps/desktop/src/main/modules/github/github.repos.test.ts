import { describe, expect, it } from 'vitest'
import type { WebApi } from '../../infra/web-api'
import { listUserRepos } from './github.repos'

const repo = (i: number, extra: Record<string, unknown> = {}) => ({
  full_name: `me/r${i}`,
  private: i % 2 === 0,
  description: null,
  clone_url: `https://github.com/me/r${i}.git`,
  html_url: `https://github.com/me/r${i}`,
  pushed_at: '2026-01-02T03:04:05Z',
  ...extra
})

describe('GitHub 仓库列表', () => {
  it('分页读取到不足一页为止，只保留 github.com 的 https 地址，令牌只在请求头里', async () => {
    const urls: string[] = []
    const api: WebApi = async (url, request) => {
      urls.push(url)
      expect(request?.headers?.['Authorization']).toBe('Bearer gho_x')
      const page = Number(new URL(url).searchParams.get('page'))
      const list =
        page === 1
          ? Array.from({ length: 100 }, (_, i) => repo(i))
          : [repo(100), repo(101, { clone_url: 'git@github.com:me/x.git' })]
      return { status: 200, text: JSON.stringify(list), headers: {} }
    }
    const result = await listUserRepos(api, 'gho_x')
    expect(result.kind).toBe('ok')
    if (result.kind !== 'ok') return
    expect(result.value).toHaveLength(101)
    expect(result.value[0]).toEqual({
      fullName: 'me/r0',
      private: true,
      description: '',
      cloneUrl: 'https://github.com/me/r0.git',
      htmlUrl: 'https://github.com/me/r0',
      updatedAt: Date.parse('2026-01-02T03:04:05Z')
    })
    expect(urls).toHaveLength(2)
    expect(urls.every((u) => !u.includes('gho_x'))).toBe(true)
  })

  it('令牌失效时给出说明', async () => {
    const api: WebApi = async () => ({ status: 401, text: '{}', headers: {} })
    expect(await listUserRepos(api, 't')).toMatchObject({ code: 'token_invalid' })
  })
})
