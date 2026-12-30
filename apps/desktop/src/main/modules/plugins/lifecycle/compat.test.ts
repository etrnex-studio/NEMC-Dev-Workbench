/** 插件版本兼容性与软告警单元测试：校验 pluginApi、workbench、平台硬阻断与 MCDK/开发包软告警。 */
import { PLUGIN_CONTRACT_VERSION, type PluginManifest } from '@workbench/plugin-contract'
import { describe, expect, it } from 'vitest'
import { checkManifestCompatibility, satisfiesVersionRange } from './compat'

function baseManifest(over: Partial<PluginManifest> = {}): PluginManifest {
  return {
    schemaVersion: 1,
    id: 'compat-demo',
    name: 'Compat Demo',
    version: '1.0.0',
    tier: 'worker',
    main: 'index.mjs',
    engines: { pluginApi: '^1.0.0' },
    activationEvents: [],
    permissions: [],
    ...over
  }
}

describe('checkManifestCompatibility', () => {
  it('校验 pluginApi 版本契约（1.2.0 向后兼容 ^1.0.0 与 ^1.1.0，阻断更高次/主版本）', () => {
    expect(PLUGIN_CONTRACT_VERSION).toBe('1.2.0')
    expect(
      checkManifestCompatibility(baseManifest({ engines: { pluginApi: '^1.0.0' } }), {
        platform: 'win32',
        workbenchVersion: '0.3.1-beta'
      }).compatible
    ).toBe(true)
    expect(
      checkManifestCompatibility(baseManifest({ engines: { pluginApi: '^1.1.0' } }), {
        platform: 'win32',
        workbenchVersion: '0.3.1-beta'
      }).compatible
    ).toBe(true)
    expect(
      checkManifestCompatibility(baseManifest({ engines: { pluginApi: '^1.2.0' } }), {
        platform: 'win32',
        workbenchVersion: '0.3.1-beta'
      }).compatible
    ).toBe(true)
    const tooNew = checkManifestCompatibility(baseManifest({ engines: { pluginApi: '^1.3.0' } }), {
      platform: 'win32',
      workbenchVersion: '0.3.1-beta'
    })
    expect(tooNew.compatible).toBe(false)
    expect(tooNew.reason).toContain('pluginApi')
  })

  it('按主次修订号校验 engines.workbench（支持 -beta 预发布、运算符空格且拒绝空 ||）', () => {
    expect(satisfiesVersionRange('0.3.2-beta', '>=0.3.2')).toBe(true)
    expect(satisfiesVersionRange('0.3.2-beta', '>= 0.3.2')).toBe(true)
    expect(satisfiesVersionRange('0.3.1-beta', '>= 0.3.2')).toBe(false)
    expect(satisfiesVersionRange('0.3.1-beta', '||')).toBe(false)

    const okBeta = checkManifestCompatibility(
      baseManifest({ engines: { pluginApi: '^1.1.0', workbench: '>=0.3.1' } }),
      { platform: 'win32', workbenchVersion: '0.3.1-beta' }
    )
    expect(okBeta.compatible).toBe(true)
    expect(okBeta.reason).toBeNull()

    const blocked = checkManifestCompatibility(
      baseManifest({ engines: { pluginApi: '^1.1.0', workbench: '>=0.4.0' } }),
      { platform: 'win32', workbenchVersion: '0.3.1-beta' }
    )
    expect(blocked.compatible).toBe(false)
    expect(blocked.reason).toContain('工作台 >=0.4.0')
    expect(blocked.reason).toContain('0.3.1-beta')
  })

  it('将 engines.mcdk 与 engines.devpack 缺失或不匹配作为软告警返回而不阻断安装', () => {
    const missing = checkManifestCompatibility(
      baseManifest({
        engines: { pluginApi: '^1.0.0', mcdk: '>=2.0.0', devpack: '>=3.10.0' }
      }),
      { platform: 'win32', workbenchVersion: '0.3.1-beta', mcdkVersion: null, devpackVersion: null }
    )
    expect(missing.compatible).toBe(true)
    expect(missing.warnings).toHaveLength(2)

    const mismatched = checkManifestCompatibility(
      baseManifest({
        engines: { pluginApi: '^1.0.0', mcdk: '>=2.0.0', devpack: '>=3.10.0' }
      }),
      {
        platform: 'win32',
        workbenchVersion: '0.3.1-beta',
        mcdkVersion: '1.8.0',
        devpackVersion: '3.8.0'
      }
    )
    expect(mismatched.compatible).toBe(true)
    expect(mismatched.warnings).toHaveLength(2)
    expect(mismatched.warnings[0]).toContain('MCDK')
    expect(mismatched.warnings[1]).toContain('开发包')
  })

  it('在不支持的操作系统上硬阻断 sidecar 平台约束', () => {
    const res = checkManifestCompatibility(
      baseManifest({
        tier: 'sidecar',
        contributes: {
          sidecar: [{ id: 'encoder', executable: 'bin/enc.exe', platforms: ['win32'] }]
        }
      }),
      { platform: 'linux', workbenchVersion: '0.3.1-beta' }
    )
    expect(res.compatible).toBe(false)
    expect(res.reason).toContain('encoder')
  })
})
