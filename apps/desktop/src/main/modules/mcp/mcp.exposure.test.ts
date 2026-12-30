/** mcp.exposure 单元测试：会话模式解析、命名空间作用域、裸 plugins 16 工具上限与指令映射。 */
import { describe, expect, it } from 'vitest'
import type { McpPluginScope } from '../../../shared/dto/mcp'
import {
  BARE_PLUGINS_DIRECT_CAP,
  buildScopedMcpUrl,
  isToolExposedDirectly,
  parseSessionExposure,
  selectExposedTools
} from './mcp.exposure'
import { instructionsForSession } from './mcp.instructions'

describe('mcp.exposure', () => {
  it('解析 query 中的 mode 与 scope（含 plugin:<id>[:<group>]），非法值静默兜底并限制上限为 8', () => {
    expect(parseSessionExposure(undefined, 'compact')).toEqual({ mode: 'compact', scopes: [] })
    expect(
      parseSessionExposure({ mode: 'invalid', scope: 'studio_ui,unknown,studio_ui' }, 'full')
    ).toEqual({
      mode: 'full',
      scopes: ['studio_ui']
    })
    expect(
      parseSessionExposure(
        {
          mode: 'compact',
          scope:
            'plugin:alpha,plugin:beta:camera_v2,plugin:BAD,plugin:alpha:BadGroup,plugin:alpha:g1:extra,plugin:alpha'
        },
        'full'
      )
    ).toEqual({
      mode: 'compact',
      scopes: ['plugin:alpha', 'plugin:beta:camera_v2']
    })
    const many =
      'workbench,projects,studio_ui,testing,docs,platform,data,plugin:alpha,plugin:beta,projects'
    const parsed = parseSessionExposure({ mode: 'compact', scope: many }, 'full')
    expect(parsed.mode).toBe('compact')
    expect(parsed.scopes.length).toBeLessThanOrEqual(8)
    expect(new Set(parsed.scopes).size).toBe(parsed.scopes.length)
  })

  it('按 full / compact / compact+scope（含插件命名空间）准确判定工具是否直出', () => {
    expect(
      isToolExposedDirectly(
        { name: 'platform_reply_comment', group: 'platform' },
        { mode: 'full', scopes: [] }
      )
    ).toBe(true)
    expect(
      isToolExposedDirectly(
        { name: 'workbench_status', group: 'workbench' },
        { mode: 'compact', scopes: [] }
      )
    ).toBe(true)
    expect(
      isToolExposedDirectly(
        { name: 'studio_ui_inspect', group: 'studio_ui' },
        { mode: 'compact', scopes: [] }
      )
    ).toBe(false)
    expect(
      isToolExposedDirectly(
        { name: 'studio_ui_inspect', group: 'studio_ui' },
        { mode: 'compact', scopes: ['studio_ui'] }
      )
    ).toBe(true)
    expect(
      isToolExposedDirectly(
        { name: 'studio_anim_inspect', group: 'studio_anim' },
        { mode: 'compact', scopes: ['studio_anim'] }
      )
    ).toBe(true)
    expect(
      isToolExposedDirectly(
        { name: 'studio_ui_inspect', group: 'studio_ui' },
        { mode: 'compact', scopes: ['studio_anim'] }
      )
    ).toBe(false)
    expect(
      isToolExposedDirectly(
        { name: 'studio_anim_inspect', group: 'studio_anim' },
        { mode: 'compact', scopes: ['studio_ui'] }
      )
    ).toBe(false)
    expect(
      isToolExposedDirectly(
        { name: 'plugin_alpha_ping', group: 'plugins', pluginId: 'alpha', pluginGroupId: 'cam' },
        { mode: 'compact', scopes: ['plugin:alpha'] }
      )
    ).toBe(true)
    expect(
      isToolExposedDirectly(
        { name: 'plugin_alpha_ping', group: 'plugins', pluginId: 'alpha', pluginGroupId: 'cam' },
        { mode: 'compact', scopes: ['plugin:alpha:cam'] }
      )
    ).toBe(true)
    expect(
      isToolExposedDirectly(
        { name: 'plugin_alpha_ping', group: 'plugins', pluginId: 'alpha', pluginGroupId: 'other' },
        { mode: 'compact', scopes: ['plugin:alpha:cam'] }
      )
    ).toBe(false)
    expect(
      isToolExposedDirectly(
        { name: 'plugin_beta_ping', group: 'plugins', pluginId: 'beta' },
        { mode: 'compact', scopes: ['plugin:alpha'] }
      )
    ).toBe(false)
  })

  it('selectExposedTools 对裸 scope=plugins 保留 <=16 全部兼容，超限时仅直出 core 且最多 16 个', () => {
    expect(BARE_PLUGINS_DIRECT_CAP).toBe(16)
    const makeEntry = (i: number, tier: 'core' | 'extended') => ({
      tool: {
        name: `plugin_demo_t${i}`,
        group: 'plugins' as const,
        pluginId: 'demo',
        pluginTier: tier
      }
    })

    // <= 16 个已启用插件工具：全部直出（兼容未声明 tier 的旧版插件）
    const small = Array.from({ length: 12 }, (_, i) => makeEntry(i, 'extended'))
    expect(
      selectExposedTools(small, { mode: 'compact', scopes: ['plugins'] }, () => true)
    ).toHaveLength(12)

    // 40 个已启用插件工具（6 core + 34 extended）：仅直出 6 core
    const mixed = [
      ...Array.from({ length: 6 }, (_, i) => makeEntry(i, 'core')),
      ...Array.from({ length: 34 }, (_, i) => makeEntry(i + 6, 'extended'))
    ]
    const mixedOut = selectExposedTools(mixed, { mode: 'compact', scopes: ['plugins'] }, () => true)
    expect(mixedOut).toHaveLength(6)
    expect(mixedOut.every((e) => e.tool.pluginTier === 'core')).toBe(true)

    // 20 个 core + 10 个 extended：截断至最多 16 个 core
    const manyCore = [
      ...Array.from({ length: 20 }, (_, i) => makeEntry(i, 'core')),
      ...Array.from({ length: 10 }, (_, i) => makeEntry(i + 20, 'extended'))
    ]
    const cappedOut = selectExposedTools(
      manyCore,
      { mode: 'compact', scopes: ['plugins'] },
      () => true
    )
    expect(cappedOut).toHaveLength(16)
    expect(cappedOut.every((e) => e.tool.pluginTier === 'core')).toBe(true)
  })

  it('instructionsForSession 将 plugin:* 作用域去重映射至 plugins 段落且不含 undefined', () => {
    const scopeA: McpPluginScope = 'plugin:alpha'
    const scopeB: McpPluginScope = 'plugin:beta:camera'
    const text = instructionsForSession({
      mode: 'compact',
      scopes: [scopeA, scopeB, 'plugins']
    })
    expect(text).not.toContain('undefined')
    const matches = text.match(/插件工具（plugin_\*）/g) ?? []
    expect(matches).toHaveLength(1)
  })

  it('生成带 mode 与合法 scope（含 plugin:*）的作用域连接 URL', () => {
    const base = 'http://127.0.0.1:42619/mcp'
    expect(buildScopedMcpUrl(base)).toBe(base)
    expect(buildScopedMcpUrl(base, { mode: 'compact' })).toBe(`${base}?mode=compact`)
    expect(buildScopedMcpUrl(base, { mode: 'compact', scopes: ['studio_ui', 'projects'] })).toBe(
      `${base}?mode=compact&scope=studio_ui%2Cprojects`
    )
    expect(buildScopedMcpUrl(base, { mode: 'compact', scopes: ['studio_anim'] })).toBe(
      `${base}?mode=compact&scope=studio_anim`
    )
    expect(
      buildScopedMcpUrl(base, {
        mode: 'compact',
        scopes: ['plugin:cinema', 'plugin:cinema:camera', 'plugin:BAD' as McpPluginScope]
      })
    ).toBe(`${base}?mode=compact&scope=plugin%3Acinema%2Cplugin%3Acinema%3Acamera`)
  })
})
