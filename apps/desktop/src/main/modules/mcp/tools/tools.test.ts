import { describe, expect, it } from 'vitest'
import { ok } from '@workbench/shared'
import type { CallRoute } from '../../../ipc/router'
import { fakeCall, runTool as run } from './__fixtures__/fake-call'
import { MCP_TOOLS, renderOutput } from './index'

const NAME = /^[a-z][a-z0-9_]{0,63}$/

describe('MCP 工具目录', () => {
  it('名称唯一且合规，说明不为空', () => {
    const names = MCP_TOOLS.map((t) => t.name)
    expect(new Set(names).size).toBe(names.length)
    for (const t of MCP_TOOLS) {
      expect(t.name).toMatch(NAME)
      expect(t.description.length).toBeGreaterThan(10)
    }
  })

  it('向平台写入的工具都标为 platform，高风险工具标为受限', () => {
    const writes = MCP_TOOLS.filter((t) => t.group === 'platform' && t.risk !== 'read')
    expect(writes.length).toBeGreaterThanOrEqual(14)
    expect(writes.every((t) => t.risk === 'platform')).toBe(true)
    expect(MCP_TOOLS.find((t) => t.name === 'mcdk_cli')?.restricted).toBe(true)
    expect(MCP_TOOLS.find((t) => t.name === 'project_delete')?.restricted).toBe(true)
  })
})

describe('离箱 MCDK 工具', () => {
  it('testing_screenshot 带有图片块时输出 MCP image content', async () => {
    const { call } = fakeCall({
      'logs:sources': [
        { id: 'live1', kind: 'live', saveId: 's0123456789', state: 'ready', startedAt: 2 }
      ],
      'logs:screenshot': {
        ok: true,
        output: 'captured',
        text: 'captured',
        structured: { path: 'a.png' },
        images: [{ data: 'AQID', mimeType: 'image/png' }],
        durationMs: 12
      }
    })
    const output = await run('testing_screenshot', { saveId: 's0123456789' }, call)
    const rendered = renderOutput(output)
    expect(rendered.content).toHaveLength(2)
    expect(rendered.content[1]).toEqual({ type: 'image', data: 'AQID', mimeType: 'image/png' })
  })
})

describe('testing_launch', () => {
  const save = {
    id: 's0123456789',
    projectId: 'p',
    name: 'Agent 测试',
    isolation: 'worlds',
    options: { gameMode: 'survival' },
    resetWorld: true,
    extraProjectIds: ['q']
  }

  it('新建时名称不重复，默认带上前置', async () => {
    const { call, calls } = fakeCall({
      'testing:overview': { saves: [save] },
      'projects:peek': { testWith: ['dep'] },
      'testing:launch': { ...save, iconUrl: 'data:', snapshots: [] }
    })
    await run('testing_launch', { projectId: 'p', gameMode: 'adventure' }, call)
    const [, input] = calls.find(([c]) => c === 'testing:launch') ?? []
    expect(input).toMatchObject({
      saveId: null,
      name: 'Agent 测试 2',
      isolation: 'full',
      extraProjectIds: ['dep'],
      options: { gameMode: 'adventure', worldType: 'infinite' }
    })
  })

  it('再次启动已有存档时沿用它的设置', async () => {
    const { call, calls } = fakeCall({
      'testing:overview': { saves: [save] },
      'testing:launch': { ...save, iconUrl: '', snapshots: [] }
    })
    const result = await run('testing_launch', { projectId: 'p', saveId: save.id }, call)
    expect(calls.find(([c]) => c === 'testing:launch')?.[1]).toMatchObject({
      saveId: save.id,
      isolation: 'worlds',
      resetWorld: true,
      extraProjectIds: ['q']
    })
    expect(result).toMatchObject({ kind: 'ok', value: { snapshots: [] } })
    expect(result.kind === 'ok' && 'iconUrl' in (result.value as object)).toBe(false)
  })
})

describe('testing_logs', () => {
  it('只看错误时带上 Traceback 的后续行，并只取最后几行', async () => {
    const lines = [
      '[INFO] a',
      'Traceback (most recent call last):',
      '  File "x.py", line 1',
      '[INFO] b'
    ]
    const { call } = fakeCall({
      'logs:sources': [
        { id: 'old', kind: 'live', saveId: 's0123456789', state: 'exited', startedAt: 1 },
        { id: 'new', kind: 'live', saveId: 's0123456789', state: 'ready', startedAt: 2 }
      ],
      'logs:read': {
        sourceId: 'new',
        lines: lines.map((text, seq) => ({ seq, text, at: 0 })),
        next: 4,
        dropped: 0
      }
    })
    const result = await run(
      'testing_logs',
      { saveId: 's0123456789', errorsOnly: true, limit: 1 },
      call
    )
    expect(result).toMatchObject({
      kind: 'ok',
      value: { lines: [{ seq: 2, text: '  File "x.py", line 1' }], omitted: 1, next: 4 }
    })
  })

  it('没有运行中的实例时执行代码失败', async () => {
    const { call } = fakeCall({ 'logs:sources': [] })
    expect(
      await run('testing_execute', { saveId: 's0123456789', code: 'print 1' }, call)
    ).toMatchObject({ code: 'save_not_running' })
  })
})

describe('docs_search', () => {
  it('每个词都要命中，标题命中排在前面', async () => {
    const catalog = (section: string) => ({
      section,
      stale: section === 'mconline',
      pages: [
        { path: '/a', title: '实体事件', headers: [{ level: 2, title: 'OnEntityHurt' }] },
        { path: '/b', title: 'OnEntityHurt 说明', headers: [] },
        { path: '/c', title: '方块', headers: [] }
      ]
    })
    const call = (async (_channel: string, request: { section: string }) =>
      ok(catalog(request.section))) as unknown as CallRoute
    const result = await run('docs_search', { query: 'onentityhurt' }, call)
    const value = (result.kind === 'ok' ? result.value : null) as {
      total: number
      offlineSections: string[]
      results: { path: string; headers: string[] }[]
    }
    expect(value).toMatchObject({ total: 6, offlineSections: ['mconline'] })
    expect(value.results.map((r) => r.path)).toEqual(['/b', '/b', '/b', '/a', '/a', '/a'])
    expect(value.results[3]?.headers).toEqual(['OnEntityHurt'])
  })
})

describe('docs_search_text', () => {
  const result = (path: string) => ({
    section: 'mcdocs',
    path,
    title: '实体类型',
    trail: ['ModAPI', '接口'],
    hitCount: 4,
    hits: [{ snippet: 'comp.GetEngineType()', marks: [[5, 18]], occurrence: 2, heading: false }]
  })

  it('省略部分时三部分都搜，输出片段与目录位置并按 limit 截取', async () => {
    const { call, calls } = fakeCall({
      'devdocs:search': {
        keyword: 'GetEngineType',
        section: null,
        results: [result('/a'), result('/b')],
        total: 2
      }
    })
    const output = await run('docs_search_text', { keyword: ' GetEngineType ', limit: 1 }, call)
    expect(calls).toEqual([['devdocs:search', { keyword: 'GetEngineType', section: null }]])
    expect(output).toEqual({
      kind: 'ok',
      value: {
        total: 2,
        results: [
          {
            section: 'mcdocs',
            path: '/a',
            title: '实体类型',
            location: 'ModAPI / 接口',
            hitCount: 4,
            snippets: ['comp.GetEngineType()']
          }
        ]
      }
    })
  })
})
