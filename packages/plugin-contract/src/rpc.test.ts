import { describe, expect, it } from 'vitest'
import {
  isPluginRpcMessage,
  PLUGIN_RPC_VERSION,
  type PluginPlatformApi,
  type PluginProjectsApi
} from './index'

describe('isPluginRpcMessage', () => {
  it('校验版本化 JSON-RPC v1 信封', () => {
    expect(PLUGIN_RPC_VERSION).toBe(1)
    expect(
      isPluginRpcMessage({
        v: 1,
        id: 'req-1',
        kind: 'request',
        capability: 'testing',
        method: 'listInstances',
        payload: null
      })
    ).toBe(true)
    expect(
      isPluginRpcMessage({
        v: 1,
        id: 'req-2',
        kind: 'request',
        capability: 'platform',
        method: 'getListingDetail',
        payload: { id: '123456' }
      })
    ).toBe(true)
    expect(
      isPluginRpcMessage({
        v: 2,
        id: 'req-1',
        kind: 'request',
        capability: 'testing',
        method: 'listInstances'
      })
    ).toBe(false)
    expect(
      isPluginRpcMessage({
        v: 1,
        id: 'req-1',
        kind: 'request',
        capability: 'unknown',
        method: 'x'
      })
    ).toBe(false)
  })

  it('校验 PluginProjectsApi 扩展接口类型', async () => {
    const api: PluginProjectsApi = {
      getSnapshot: async () => null,
      list: async () => [],
      listAssets: async () => [],
      resolveAssetMedia: async () => null
    }
    expect(await api.list()).toEqual([])
    expect(await api.listAssets('p1', { categories: ['textures'], limit: 50 })).toEqual([])
    expect(await api.resolveAssetMedia('p1', 'textures/a.png')).toBeNull()
  })

  it('校验 PluginPlatformApi 扩展接口类型', async () => {
    const api: PluginPlatformApi = {
      listChannels: async () => [
        { channel: 'listing:detail', permission: 'platform:read', risk: 'medium' }
      ],
      call: async () => null as never,
      read: async () => null as never,
      write: async () => null as never,
      publish: async () => null as never,
      listListings: async () => null as never,
      getListingDetail: async () => null as never,
      getItemDetail: async () => null as never,
      getListingBriefs: async () => null as never,
      getListingRows: async () => null as never,
      getListingFeedback: async () => null as never,
      getEditorItem: async () => null as never,
      saveEditorItem: async () => null as never,
      getDeveloperOverview: async () => null as never
    }
    expect(await api.listChannels()).toHaveLength(1)
  })
})
