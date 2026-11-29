import { describe, expect, it, vi } from 'vitest'
import { ok } from '@workbench/shared'
import { createMemoryStore } from '../../infra/json-store'
import type { PublicFetch } from '../../infra/public-fetch'
import type { DocsCache } from './devdocs.cache'
import { createDocFavorites, emptyFavorites, type FavoritesFile } from './devdocs.favorites'
import { createDevDocsService } from './devdocs.service'

const logger = { debug() {}, info() {}, warn() {}, error() {} }

const INDEX_HTML = '<script src="/dev/mcmanual/mc-dev/assets/js/app.1a2b3c.js"></script>'
const APP_JS =
  'var na={title:"站",pages:[' +
  '{title:"概述",path:"/mcdocs/a.html",headers:[]},' +
  '{title:"指南",path:"/mcguide/b.html",headers:[]},' +
  '{title:"课程",path:"/mconline/c.html",headers:[]}' +
  '],themeConfig:{sidebar:{"/mcdocs/":["/mcdocs/a"],"/mcguide/":["/mcguide/b"],"/mconline/":["/mconline/c"]}}}'
const PAGE_HTML = '<div class="theme-default-content"><h1>概述</h1><p>正文</p></div>'

function memoryCache(): DocsCache {
  const map = new Map<string, Parameters<DocsCache['set']>[1]>()
  return {
    get: async (k) => map.get(k) ?? null,
    set: async (k, v) => void map.set(k, v)
  }
}

describe('开发文档目录缓存、并发去重与并行检索', () => {
  it('TTL 内重复打开页面不重发 index.html，并发请求合并为一次，过期后再刷新', async () => {
    let clock = 1000
    const fetch = vi.fn<PublicFetch>(async (url) => {
      if (url.endsWith('app.1a2b3c.js'))
        return ok({ status: 200, text: APP_JS, lastModified: null })
      if (url.endsWith('/mcdocs/a.html'))
        return ok({ status: 200, text: PAGE_HTML, lastModified: null })
      return ok({ status: 200, text: INDEX_HTML, lastModified: null })
    })
    const service = createDevDocsService({
      fetch,
      cache: memoryCache(),
      favorites: createDocFavorites(createMemoryStore<FavoritesFile>(emptyFavorites()), () => 1),
      logger,
      now: () => clock
    })

    // 并发获取同一部分目录：合并为一次网络拉取
    const [c1, c2] = await Promise.all([service.catalog('mcdocs'), service.catalog('mcdocs')])
    expect(c1.kind).toBe('ok')
    expect(c2.kind).toBe('ok')
    const indexCalls = () =>
      fetch.mock.calls.filter(([u]) => !u.endsWith('.js') && !u.endsWith('.html')).length
    expect(indexCalls()).toBe(1)

    // TTL 内打开正文不再重发入口页条件请求
    const page = await service.page('mcdocs', '/mcdocs/a.html')
    expect(page.kind).toBe('ok')
    expect(indexCalls()).toBe(1)

    // 超过 5 分钟 TTL 后重新校验入口页
    clock += 6 * 60_000
    await service.catalog('mcdocs')
    expect(indexCalls()).toBe(2)
  })

  it('全部分区搜索时并行拉取三部分目录而不是串行等待', async () => {
    let active = 0
    let peak = 0
    const fetch = vi.fn<PublicFetch>(async (url) => {
      if (url.includes('/search?')) {
        return ok({
          status: 200,
          text: JSON.stringify({ code: 200, msg: 'ok', data: [] }),
          lastModified: null
        })
      }
      if (url.endsWith('app.1a2b3c.js'))
        return ok({ status: 200, text: APP_JS, lastModified: null })
      active += 1
      peak = Math.max(peak, active)
      await new Promise((r) => setTimeout(r, 15))
      active -= 1
      return ok({ status: 200, text: INDEX_HTML, lastModified: null })
    })
    const service = createDevDocsService({
      fetch,
      cache: memoryCache(),
      favorites: createDocFavorites(createMemoryStore<FavoritesFile>(emptyFavorites()), () => 1),
      logger
    })

    const res = await service.search('ModAPI', null)
    expect(res.kind).toBe('ok')
    expect(peak).toBe(3)
  })
})
