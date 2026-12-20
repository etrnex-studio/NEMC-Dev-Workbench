/** 插件平台能力桥接单元测试：校验全量平台通道分级覆盖、权限隔离、便捷别名与凭据通道阻断。 */
import type { PluginPermission, PluginPlatformChannelInfo } from '@workbench/plugin-contract'
import { fail, ok } from '@workbench/shared'
import { describe, expect, it, vi } from 'vitest'
import { ANALYTICS_CHANNELS } from '../../../../shared/ipc/areas/analytics'
import { COMMUNITY_CHANNELS } from '../../../../shared/ipc/areas/community'
import { DEVELOPER_CHANNELS } from '../../../../shared/ipc/areas/developer'
import { EDITOR_CHANNELS } from '../../../../shared/ipc/areas/editor'
import { INCENTIVE_CHANNELS } from '../../../../shared/ipc/areas/incentive'
import { INCOME_CHANNELS } from '../../../../shared/ipc/areas/income'
import { LISTING_CHANNELS } from '../../../../shared/ipc/areas/listing'
import { MARKETING_CHANNELS } from '../../../../shared/ipc/areas/marketing'
import { MCP_CHANNELS } from '../../../../shared/ipc/areas/mcp'
import { PLUGINS_CHANNELS } from '../../../../shared/ipc/areas/plugins'
import { RESOURCES_CHANNELS } from '../../../../shared/ipc/areas/resources'
import { SESSION_CHANNELS } from '../../../../shared/ipc/areas/session'
import { SETTINGS_CHANNELS } from '../../../../shared/ipc/areas/settings'
import { SHELL_CHANNELS } from '../../../../shared/ipc/areas/shell'
import type { Logger } from '../../../infra/logger'
import type { PersistedPluginRecord } from '../storage'
import {
  handlePlatformCall,
  PLATFORM_PUBLISH_CHANNELS,
  PLATFORM_READ_CHANNELS,
  PLATFORM_WRITE_CHANNELS
} from './platform-bridge'

function makeRecord(grantedPermissions: readonly PluginPermission[]): PersistedPluginRecord {
  return {
    id: 'demo-platform-plugin',
    name: 'Demo Platform Plugin',
    activeVersion: '1.0.0',
    previousVersion: null,
    state: 'active',
    enabled: true,
    grantedPermissions,
    sourceKind: 'dev-dir',
    sourceRef: '/tmp/demo',
    devLinkPath: '/tmp/demo',
    trustLevel: 'local',
    signatureVerified: false,
    sha256: null,
    faultReason: null,
    crashTimestamps: [],
    installedAt: 1,
    updatedAt: 1
  }
}

function makeLogger() {
  const info = vi.fn()
  const logger: Logger = { debug() {}, info, warn() {}, error() {} }
  return { logger, info }
}

describe('platform-bridge', () => {
  it('覆盖全部平台业务 IPC 通道且无重复、无遗漏，并严格屏蔽会话与设置通道', () => {
    const allPlatformChannels = [
      ...SHELL_CHANNELS,
      ...LISTING_CHANNELS,
      ...EDITOR_CHANNELS,
      ...COMMUNITY_CHANNELS,
      ...ANALYTICS_CHANNELS,
      ...INCOME_CHANNELS,
      ...DEVELOPER_CHANNELS,
      ...INCENTIVE_CHANNELS,
      ...RESOURCES_CHANNELS,
      ...MARKETING_CHANNELS
    ]
    const classified = [
      ...PLATFORM_READ_CHANNELS,
      ...PLATFORM_WRITE_CHANNELS,
      ...PLATFORM_PUBLISH_CHANNELS
    ]
    expect(new Set(classified).size).toBe(classified.length)
    expect(new Set(classified)).toEqual(new Set(allPlatformChannels))

    const forbidden = [
      ...SESSION_CHANNELS,
      ...SETTINGS_CHANNELS,
      ...MCP_CHANNELS,
      ...PLUGINS_CHANNELS
    ]
    const classifiedSet = new Set<string>(classified)
    for (const ch of forbidden) {
      expect(classifiedSet.has(ch)).toBe(false)
    }
  })

  it('listChannels 返回完整通道清单及正确的权限与风险等级', async () => {
    const { logger } = makeLogger()
    const list = (await handlePlatformCall({
      platformApi: undefined,
      logger,
      record: makeRecord([]),
      method: 'listChannels',
      payload: undefined
    })) as readonly PluginPlatformChannelInfo[]
    expect(list.find((c) => c.channel === 'listing:detail')).toEqual({
      channel: 'listing:detail',
      permission: 'platform:read',
      risk: 'medium'
    })
    expect(list.find((c) => c.channel === 'editor:save')).toEqual({
      channel: 'editor:save',
      permission: 'platform:write',
      risk: 'high'
    })
    expect(list.find((c) => c.channel === 'listing:apply-review')).toEqual({
      channel: 'listing:apply-review',
      permission: 'platform:publish',
      risk: 'high'
    })
  })

  it('支持 getListingDetail / getItemDetail / listListings 等便捷只读接口并校验 platform:read', async () => {
    const invoke = vi.fn(async (channel: string, payload: unknown) => ok({ channel, payload }))
    const { logger, info } = makeLogger()
    const readRecord = makeRecord(['platform:read'])

    await expect(
      handlePlatformCall({
        platformApi: { invoke },
        logger,
        record: makeRecord([]),
        method: 'getListingDetail',
        payload: { id: '466123456' }
      })
    ).rejects.toThrow('未获得权限 platform:read')

    const detail = await handlePlatformCall({
      platformApi: { invoke },
      logger,
      record: readRecord,
      method: 'getListingDetail',
      payload: { id: '466123456' }
    })
    expect(detail).toEqual({ channel: 'listing:detail', payload: { id: '466123456' } })

    const itemDetail = await handlePlatformCall({
      platformApi: { invoke },
      logger,
      record: readRecord,
      method: 'getItemDetail',
      payload: '466123456'
    })
    expect(itemDetail).toEqual({ channel: 'listing:detail', payload: { id: '466123456' } })

    const listings = await handlePlatformCall({
      platformApi: { invoke },
      logger,
      record: readRecord,
      method: 'listListings',
      payload: { keyword: 'demo' }
    })
    expect(listings).toEqual({
      channel: 'listing:list',
      payload: {
        start: 0,
        span: 50,
        keyword: 'demo',
        statuses: [],
        types: [],
        playPlan: null,
        sort: null
      }
    })

    const overview = await handlePlatformCall({
      platformApi: { invoke },
      logger,
      record: readRecord,
      method: 'getDeveloperOverview',
      payload: undefined
    })
    expect(overview).toEqual({ channel: 'developer:overview', payload: null })
    expect(info).not.toHaveBeenCalled()
  })

  it('严格隔离 platform:write 与 platform:publish 权限并记录高危调用审计日志', async () => {
    const invoke = vi.fn(async (channel: string, payload: unknown) => ok({ channel, payload }))
    const { logger, info } = makeLogger()

    // 仅持有 platform:read 时拒绝写与发布通道
    await expect(
      handlePlatformCall({
        platformApi: { invoke },
        logger,
        record: makeRecord(['platform:read']),
        method: 'write',
        payload: { channel: 'editor:save', payload: { id: '1' } }
      })
    ).rejects.toThrow('未获得权限 platform:write')

    // 仅持有 platform:write 时允许写操作，但拒绝 publish 类高危操作
    const saved = await handlePlatformCall({
      platformApi: { invoke },
      logger,
      record: makeRecord(['platform:write']),
      method: 'saveEditorItem',
      payload: { id: '1' }
    })
    expect(saved).toEqual({ channel: 'editor:save', payload: { id: '1' } })
    expect(info).toHaveBeenCalledTimes(1)

    await expect(
      handlePlatformCall({
        platformApi: { invoke },
        logger,
        record: makeRecord(['platform:read', 'platform:write']),
        method: 'call',
        payload: { channel: 'listing:apply-review', payload: { id: '1' } }
      })
    ).rejects.toThrow('未获得权限 platform:publish')

    // 跨分级接口调用被显式阻断
    await expect(
      handlePlatformCall({
        platformApi: { invoke },
        logger,
        record: makeRecord(['platform:read', 'platform:write', 'platform:publish']),
        method: 'read',
        payload: { channel: 'editor:save', payload: {} }
      })
    ).rejects.toThrow('不能通过 platform:read 接口调用')

    // 持有 platform:publish 允许审核/上架/删除通道
    const published = await handlePlatformCall({
      platformApi: { invoke },
      logger,
      record: makeRecord(['platform:publish']),
      method: 'publish',
      payload: { channel: 'listing:cancel-review', payload: { id: '1' } }
    })
    expect(published).toEqual({ channel: 'listing:cancel-review', payload: { id: '1' } })
    expect(info).toHaveBeenCalledTimes(2)
  })

  it('拒绝访问非平台白名单通道并透传宿主通道错误', async () => {
    const invoke = vi.fn(async () => fail('unauthenticated', '请先登录开发者平台'))
    const { logger } = makeLogger()
    const allPerms = makeRecord(['platform:read', 'platform:write', 'platform:publish'])

    await expect(
      handlePlatformCall({
        platformApi: { invoke },
        logger,
        record: allPerms,
        method: 'call',
        payload: { channel: 'accounts:list' }
      })
    ).rejects.toThrow('不允许插件访问平台通道：accounts:list')

    await expect(
      handlePlatformCall({
        platformApi: { invoke },
        logger,
        record: allPerms,
        method: 'call',
        payload: { channel: 'login:cookie', payload: { header: 'x' } }
      })
    ).rejects.toThrow('不允许插件访问平台通道：login:cookie')

    await expect(
      handlePlatformCall({
        platformApi: { invoke },
        logger,
        record: allPerms,
        method: 'getListingDetail',
        payload: { id: '1' }
      })
    ).rejects.toThrow('请先登录开发者平台')
  })

  it('校验 editor:upload-project-package 叠加 fs:project-read、高风险改价归类及原型方法防护', async () => {
    const invoke = vi.fn(async (channel: string, payload: unknown) => ok({ channel, payload }))
    const { logger } = makeLogger()

    await expect(
      handlePlatformCall({
        platformApi: { invoke },
        logger,
        record: makeRecord(['platform:write']),
        method: 'write',
        payload: { channel: 'editor:upload-project-package', payload: { projectId: 'p1' } }
      })
    ).rejects.toThrow('未获得权限 fs:project-read')

    const uploaded = await handlePlatformCall({
      platformApi: { invoke },
      logger,
      record: makeRecord(['platform:write', 'fs:project-read']),
      method: 'write',
      payload: { channel: 'editor:upload-project-package', payload: { projectId: 'p1' } }
    })
    expect(uploaded).toEqual({
      channel: 'editor:upload-project-package',
      payload: { projectId: 'p1' }
    })

    for (const ch of ['listing:change-price', 'agreements:answer', 'editor:guide-remove']) {
      await expect(
        handlePlatformCall({
          platformApi: { invoke },
          logger,
          record: makeRecord(['platform:write']),
          method: 'call',
          payload: { channel: ch }
        })
      ).rejects.toThrow('未获得权限 platform:publish')
    }

    for (const badMethod of ['toString', 'constructor', '__proto__']) {
      await expect(
        handlePlatformCall({
          platformApi: { invoke },
          logger,
          record: makeRecord(['platform:read']),
          method: badMethod,
          payload: null
        })
      ).rejects.toThrow(`不支持的 platform 方法：${badMethod}`)
    }
  })
})
