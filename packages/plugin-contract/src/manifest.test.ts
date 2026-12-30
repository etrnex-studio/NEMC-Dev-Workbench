import { describe, expect, it } from 'vitest'
import {
  PLUGIN_CONTRACT_VERSION,
  PLUGIN_MAX_EDITOR_DOMAIN_MCP_SCOPES,
  PLUGIN_MAX_MCP_CORE_TOOLS,
  PLUGIN_MAX_MCP_TOOLS,
  PLUGIN_MAX_MCP_TOOL_GROUPS,
  PLUGIN_SCHEMA_VERSION,
  validatePluginManifest
} from './index'

const VALID_SHA256 = 'a'.repeat(64)

function baseManifest(): Record<string, unknown> {
  return {
    schemaVersion: 1,
    id: 'nemc-cinema',
    name: 'NEMC Cinema',
    version: '1.0.0',
    tier: 'worker',
    engines: { pluginApi: '^1.0.0' },
    main: './dist/index.js',
    activationEvents: ['onView:cinema-panel', 'onBeforeTestLaunch'],
    permissions: ['testing:packs', 'testing:mcdk-dll', 'fs:data'],
    resources: { memoryMb: 128 }
  }
}

describe('validatePluginManifest', () => {
  it('导出版本常量并接受合法的 worker 清单', () => {
    expect(PLUGIN_CONTRACT_VERSION).toBe('1.2.0')
    expect(PLUGIN_SCHEMA_VERSION).toBe(1)
    expect(PLUGIN_MAX_MCP_TOOL_GROUPS).toBe(8)
    expect(PLUGIN_MAX_MCP_TOOLS).toBe(32)
    expect(PLUGIN_MAX_MCP_CORE_TOOLS).toBe(4)
    expect(PLUGIN_MAX_EDITOR_DOMAIN_MCP_SCOPES).toBe(4)
    const res = validatePluginManifest(baseManifest())
    expect(res.ok).toBe(true)
    expect(
      validatePluginManifest({
        ...baseManifest(),
        engines: { pluginApi: '^1.1.0', workbench: '>=0.3.2', mcdk: '>=1.0.0', devpack: '>=3.0.0' }
      }).ok
    ).toBe(true)
    expect(
      validatePluginManifest({
        ...baseManifest(),
        engines: { pluginApi: '^1.1.0', workbench: '' }
      }).ok
    ).toBe(false)
    expect(
      validatePluginManifest({
        ...baseManifest(),
        engines: { pluginApi: '^1.1.0', mcdk: 123 }
      }).ok
    ).toBe(false)
  })

  it('允许无 main 的声明式插件，但拒绝缺少 main 的 worker/sidecar 插件', () => {
    const declarative = {
      ...baseManifest(),
      tier: 'declarative',
      main: undefined,
      contributes: {
        views: [
          {
            id: 'overview',
            title: '预设概览',
            slot: 'plugins-hub',
            renderer: 'declarative',
            schema: { type: 'empty', title: '就绪' }
          }
        ]
      }
    }
    expect(validatePluginManifest(declarative).ok).toBe(true)

    const workerNoMain = { ...baseManifest(), main: undefined }
    const invalidWorker = validatePluginManifest(workerNoMain)
    expect(invalidWorker.ok).toBe(false)

    const sidecarNoMain = { ...baseManifest(), tier: 'sidecar', main: undefined }
    expect(validatePluginManifest(sidecarNoMain).ok).toBe(false)
  })

  it('拒绝目录穿越、绝对路径、盘符、反斜杠与空路径', () => {
    const badPaths = [
      '../escape.js',
      'dist/../../escape.js',
      '/abs/index.js',
      'C:\\plugin\\index.js',
      'dist\\index.js',
      './',
      '.',
      ''
    ]
    for (const bad of badPaths) {
      const m = { ...baseManifest(), main: bad }
      const res = validatePluginManifest(m)
      expect(res.ok).toBe(false)
    }
  })

  it('校验 id、name、version 与内存上限范围', () => {
    expect(validatePluginManifest({ ...baseManifest(), id: 'A_Bad' }).ok).toBe(false)
    expect(validatePluginManifest({ ...baseManifest(), name: 'x'.repeat(65) }).ok).toBe(false)
    expect(validatePluginManifest({ ...baseManifest(), version: '1.0' }).ok).toBe(false)
    expect(validatePluginManifest({ ...baseManifest(), resources: { memoryMb: 63 } }).ok).toBe(
      false
    )
    expect(validatePluginManifest({ ...baseManifest(), resources: { memoryMb: 257 } }).ok).toBe(
      false
    )
    expect(validatePluginManifest({ ...baseManifest(), resources: { memoryMb: 64 } }).ok).toBe(true)
    expect(validatePluginManifest({ ...baseManifest(), resources: { memoryMb: 256 } }).ok).toBe(
      true
    )
  })

  it('拒绝通配符 * 激活事件、空后缀事件及未知权限', () => {
    expect(validatePluginManifest({ ...baseManifest(), activationEvents: ['*'] }).ok).toBe(false)
    expect(validatePluginManifest({ ...baseManifest(), activationEvents: ['onCommand:'] }).ok).toBe(
      false
    )
    expect(validatePluginManifest({ ...baseManifest(), permissions: ['platform:admin'] }).ok).toBe(
      false
    )
  })

  it('校验图标格式、MCDK 注入模式与窗口样式白名单', () => {
    expect(
      validatePluginManifest({ ...baseManifest(), icon: { path: 'assets/icon.svg' } }).ok
    ).toBe(false)
    expect(
      validatePluginManifest({ ...baseManifest(), icon: { path: 'assets/icon.png' } }).ok
    ).toBe(true)

    const badMode = {
      ...baseManifest(),
      contributes: {
        mcdk: { dllPath: 'native/cinema.dll', injectionMode: 'both', sha256: VALID_SHA256 }
      }
    }
    expect(validatePluginManifest(badMode).ok).toBe(false)

    const badWindowStyle = {
      ...baseManifest(),
      contributes: {
        mcdk: { windowStyle: { mcdkSets: ['--evil'] } }
      }
    }
    expect(validatePluginManifest(badWindowStyle).ok).toBe(false)

    const validMcdk = {
      ...baseManifest(),
      contributes: {
        mcdk: {
          dllPath: 'native/cinema.dll',
          injectionMode: 'env',
          sha256: VALID_SHA256,
          variants: [{ arch: 'x64', dllPath: 'native/cinema-x64.dll', sha256: VALID_SHA256 }],
          windowStyle: { alwaysOnTop: true, size: { width: 1280, height: 720 } },
          optionsTxt: { gfx_vsync: 0 }
        }
      }
    }
    expect(validatePluginManifest(validMcdk).ok).toBe(true)
  })

  it('拒绝 MCP platform 风险、缺失 entry 的 iframe 视图及非法 sharedTools 摘要', () => {
    const badMcp = {
      ...baseManifest(),
      contributes: {
        mcpTools: [
          {
            name: 'danger',
            title: '危险工具',
            description: '禁止声明 platform 风险',
            risk: 'platform',
            inputSchema: { type: 'object' }
          }
        ]
      }
    }
    expect(validatePluginManifest(badMcp).ok).toBe(false)

    const badIframe = {
      ...baseManifest(),
      contributes: {
        views: [{ id: 'v1', title: '沙箱', slot: 'plugins-hub', renderer: 'iframe' }]
      }
    }
    expect(validatePluginManifest(badIframe).ok).toBe(false)

    const badShared = {
      ...baseManifest(),
      contributes: {
        sharedTools: [{ id: 'ffmpeg', version: '7.0', sha256: 'not-hex' }]
      }
    }
    expect(validatePluginManifest(badShared).ok).toBe(false)
  })

  it('支持 sidebar-page 视图槽位并校验 view.order 与 view.icon', () => {
    const validSidebar = {
      ...baseManifest(),
      activationEvents: ['onView:asset-browser'],
      contributes: {
        views: [
          {
            id: 'asset-browser',
            title: '资产浏览器',
            slot: 'sidebar-page',
            renderer: 'declarative',
            order: 10,
            icon: 'assets/tab-icon.png',
            schema: { type: 'empty', title: '就绪' }
          }
        ]
      }
    }
    expect(validatePluginManifest(validSidebar).ok).toBe(true)

    const badOrder = {
      ...baseManifest(),
      contributes: {
        views: [
          {
            id: 'v1',
            title: 'T',
            slot: 'sidebar-page',
            renderer: 'declarative',
            order: 'ten'
          }
        ]
      }
    }
    expect(validatePluginManifest(badOrder).ok).toBe(false)

    const badIconPath = {
      ...baseManifest(),
      contributes: {
        views: [
          {
            id: 'v1',
            title: 'T',
            slot: 'sidebar-page',
            renderer: 'declarative',
            icon: '../escape.png'
          }
        ]
      }
    }
    expect(validatePluginManifest(badIconPath).ok).toBe(false)
  })

  it('向后兼容不含 mcpToolGroups / group / tier 的旧版 mcpTools 清单，并支持 v1.2 分组、分级与 mcpScopes', () => {
    const legacyV11 = {
      ...baseManifest(),
      engines: { pluginApi: '^1.1.0' },
      contributes: {
        mcpTools: [
          {
            name: 'capture_frame',
            title: '截帧',
            description: '截取当前测试画面',
            risk: 'read',
            inputSchema: { type: 'object', properties: {} }
          }
        ]
      }
    }
    expect(validatePluginManifest(legacyV11).ok).toBe(true)

    const v12 = {
      ...baseManifest(),
      engines: { pluginApi: '^1.2.0' },
      contributes: {
        views: [
          { id: 'director', title: '导演台', slot: 'editor-domain', renderer: 'declarative' }
        ],
        mcpToolGroups: [
          { id: 'camera', title: '镜头与机位', description: '管理关键帧镜头轨迹' },
          { id: 'export_v2', title: '导出' }
        ],
        mcpTools: [
          {
            name: 'shot_start',
            title: '开始拍摄',
            description: '启动机位拍摄',
            risk: 'local',
            group: 'camera',
            tier: 'core',
            inputSchema: { type: 'object', properties: {} }
          },
          {
            name: 'shot_export',
            title: '导出镜头',
            description: '导出镜头序列',
            risk: 'write',
            group: 'export_v2',
            tier: 'extended',
            inputSchema: { type: 'object', properties: {} }
          },
          {
            name: 'diag_ping',
            title: '健康探针',
            description: '未声明 group 的独立工具',
            risk: 'read',
            inputSchema: { type: 'object', properties: {} }
          }
        ],
        editor: {
          domains: [
            {
              id: 'cinema',
              title: 'Cinema',
              viewId: 'director',
              mcpScopes: ['plugin:nemc-cinema', 'plugin:nemc-cinema:camera']
            }
          ]
        }
      }
    }
    expect(validatePluginManifest(v12).ok).toBe(true)
  })

  it('拒绝超过配额的 mcpToolGroups / mcpTools / core 工具与重复名称/分组', () => {
    const makeTool = (i: number, extra: Record<string, unknown> = {}) => ({
      name: `tool_${i}`,
      title: `工具 ${i}`,
      description: `描述 ${i}`,
      risk: 'read',
      inputSchema: { type: 'object' },
      ...extra
    })

    // 超过 8 个分组
    expect(
      validatePluginManifest({
        ...baseManifest(),
        contributes: {
          mcpToolGroups: Array.from({ length: 9 }, (_, i) => ({ id: `g${i}`, title: `组${i}` }))
        }
      }).ok
    ).toBe(false)

    // 超过 32 个工具
    expect(
      validatePluginManifest({
        ...baseManifest(),
        contributes: {
          mcpTools: Array.from({ length: 33 }, (_, i) => makeTool(i))
        }
      }).ok
    ).toBe(false)

    // 超过 4 个 core 工具
    expect(
      validatePluginManifest({
        ...baseManifest(),
        contributes: {
          mcpTools: Array.from({ length: 5 }, (_, i) => makeTool(i, { tier: 'core' }))
        }
      }).ok
    ).toBe(false)

    // duplicate group id
    expect(
      validatePluginManifest({
        ...baseManifest(),
        contributes: {
          mcpToolGroups: [
            { id: 'cam', title: '镜头 A' },
            { id: 'cam', title: '镜头 B' }
          ]
        }
      }).ok
    ).toBe(false)

    // duplicate tool name
    expect(
      validatePluginManifest({
        ...baseManifest(),
        contributes: {
          mcpTools: [makeTool(1), makeTool(1)]
        }
      }).ok
    ).toBe(false)
  })

  it('拒绝非法分组 ID、悬空 tool.group、非法 tier 及越权 editor.domains[].mcpScopes', () => {
    const badGroupIds = ['a:b', 'a,b', '..', 'Cam', '_other', '__other__', 'a'.repeat(33), '']
    for (const badId of badGroupIds) {
      expect(
        validatePluginManifest({
          ...baseManifest(),
          contributes: { mcpToolGroups: [{ id: badId, title: '组' }] }
        }).ok
      ).toBe(false)
    }

    // title 含换行或超 40 字符、description 超 160 字符
    expect(
      validatePluginManifest({
        ...baseManifest(),
        contributes: { mcpToolGroups: [{ id: 'cam', title: '镜头\n注入' }] }
      }).ok
    ).toBe(false)
    expect(
      validatePluginManifest({
        ...baseManifest(),
        contributes: { mcpToolGroups: [{ id: 'cam', title: 'x'.repeat(41) }] }
      }).ok
    ).toBe(false)
    expect(
      validatePluginManifest({
        ...baseManifest(),
        contributes: { mcpToolGroups: [{ id: 'cam', title: '镜头', description: 'd'.repeat(161) }] }
      }).ok
    ).toBe(false)

    // 悬空 tool.group（未声明 mcpToolGroups 或引用不存在分组）
    const toolWithGroup = {
      name: 'shot',
      title: '拍摄',
      description: '拍摄镜头',
      risk: 'read',
      group: 'missing',
      inputSchema: { type: 'object' }
    }
    expect(
      validatePluginManifest({ ...baseManifest(), contributes: { mcpTools: [toolWithGroup] } }).ok
    ).toBe(false)
    expect(
      validatePluginManifest({
        ...baseManifest(),
        contributes: { mcpToolGroups: [{ id: 'cam', title: '镜头' }], mcpTools: [toolWithGroup] }
      }).ok
    ).toBe(false)

    // 非法 tier
    expect(
      validatePluginManifest({
        ...baseManifest(),
        contributes: { mcpTools: [{ ...toolWithGroup, group: undefined, tier: 'vip' }] }
      }).ok
    ).toBe(false)

    // 越权或重复 mcpScopes
    const badScopesList = [
      ['platform'],
      ['plugins'],
      ['plugin:other-plugin'],
      ['plugin:nemc-cinema:undeclared'],
      ['plugin:nemc-cinema', 'plugin:nemc-cinema'],
      [
        'plugin:nemc-cinema',
        'plugin:nemc-cinema:g1',
        'plugin:nemc-cinema:g2',
        'plugin:nemc-cinema:g3',
        'plugin:nemc-cinema:g4'
      ]
    ]
    for (const mcpScopes of badScopesList) {
      expect(
        validatePluginManifest({
          ...baseManifest(),
          contributes: {
            mcpToolGroups: [
              { id: 'g1', title: 'G1' },
              { id: 'g2', title: 'G2' },
              { id: 'g3', title: 'G3' },
              { id: 'g4', title: 'G4' }
            ],
            editor: { domains: [{ id: 'cinema', title: 'Cinema', viewId: 'v1', mcpScopes }] }
          }
        }).ok
      ).toBe(false)
    }
  })
})
