/** 插件平台能力桥接：按通道白名单校验 platform:read / platform:write / platform:publish 权限并代理调用平台业务 IPC。 */
import type { PluginPermission, PluginPlatformPermission } from '@workbench/plugin-contract'
import { isOk } from '@workbench/shared'
import type { Logger } from '../../../infra/logger'
import type { PluginsPlatformPort } from '../plugins.ports'
import type { PersistedPluginRecord } from '../storage'
import {
  CHANNEL_EXTRA_PERMISSIONS,
  PLATFORM_CHANNEL_LIST,
  PLATFORM_CHANNEL_PERMISSION,
  PLATFORM_PUBLISH_CHANNELS,
  PLATFORM_READ_CHANNELS,
  PLATFORM_WRITE_CHANNELS
} from './platform-channels'

export { PLATFORM_PUBLISH_CHANNELS, PLATFORM_READ_CHANNELS, PLATFORM_WRITE_CHANNELS }

const DEFAULT_LISTING_QUERY = {
  start: 0,
  span: 50,
  keyword: '',
  statuses: [],
  types: [],
  playPlan: null,
  sort: null
} as const

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('RPC 参数必须为对象')
  }
  return value as Record<string, unknown>
}

function readComponentId(payload: unknown): string {
  if (typeof payload === 'string' && payload.trim().length > 0) return payload.trim()
  const obj = asRecord(payload)
  const raw = obj['id'] ?? obj['componentId']
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    throw new Error('缺少有效的组件 ID')
  }
  return raw.trim()
}

function readComponentIds(payload: unknown): string[] {
  const raw = Array.isArray(payload) ? payload : asRecord(payload)['ids']
  if (!Array.isArray(raw)) throw new Error('缺少有效的组件 ID 列表')
  return raw
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim())
    .filter((v) => v.length > 0)
}

function assertPermission(record: PersistedPluginRecord, perm: PluginPermission): void {
  if (!record.grantedPermissions.includes(perm)) {
    throw new Error(`插件 ${record.id} 未获得权限 ${perm}`)
  }
}

interface PlatformCallContext {
  readonly platformApi: PluginsPlatformPort | undefined
  readonly logger: Logger
  readonly record: PersistedPluginRecord
}

interface ResolvedPlatformCall {
  readonly channel: string
  readonly req: unknown
  readonly expected?: PluginPlatformPermission
}

async function invokeChecked(
  ctx: PlatformCallContext,
  call: ResolvedPlatformCall
): Promise<unknown> {
  const requiredPerm = PLATFORM_CHANNEL_PERMISSION.get(call.channel)
  if (!requiredPerm) {
    throw new Error(`不允许插件访问平台通道：${call.channel}`)
  }
  if (call.expected && requiredPerm !== call.expected) {
    throw new Error(`通道 ${call.channel} 属于 ${requiredPerm}，不能通过 ${call.expected} 接口调用`)
  }
  assertPermission(ctx.record, requiredPerm)
  for (const extraPerm of CHANNEL_EXTRA_PERMISSIONS[call.channel] ?? []) {
    assertPermission(ctx.record, extraPerm)
  }
  if (!ctx.platformApi) {
    throw new Error('当前宿主环境未挂载平台能力桥接')
  }
  if (requiredPerm !== 'platform:read') {
    ctx.logger.info(
      'plugins',
      `插件 ${ctx.record.id} 调用高危平台通道 (${requiredPerm})：${call.channel}`
    )
  }
  const result = await ctx.platformApi.invoke(
    call.channel,
    call.req === undefined ? null : call.req
  )
  if (!isOk(result)) throw new Error(result.message)
  return result.value
}

const GENERIC_EXPECTED: Readonly<Record<string, PluginPlatformPermission | undefined>> = {
  call: undefined,
  read: 'platform:read',
  write: 'platform:write',
  publish: 'platform:publish'
}

function resolveGenericCall(method: string, payload: unknown): ResolvedPlatformCall | null {
  if (!Object.hasOwn(GENERIC_EXPECTED, method)) return null
  const obj = asRecord(payload)
  const channel = obj['channel']
  if (typeof channel !== 'string' || channel.length === 0) {
    throw new Error('缺少有效的平台通道名称 channel')
  }
  return { channel, req: obj['payload'], expected: GENERIC_EXPECTED[method] }
}

const SHORTHAND_RESOLVERS: Readonly<Record<string, (payload: unknown) => ResolvedPlatformCall>> = {
  listListings: (payload) => {
    const query =
      payload && typeof payload === 'object' && !Array.isArray(payload)
        ? (payload as Record<string, unknown>)
        : {}
    return {
      channel: 'listing:list',
      req: { ...DEFAULT_LISTING_QUERY, ...query },
      expected: 'platform:read'
    }
  },
  getListingDetail: (payload) => ({
    channel: 'listing:detail',
    req: { id: readComponentId(payload) },
    expected: 'platform:read'
  }),
  getItemDetail: (payload) => ({
    channel: 'listing:detail',
    req: { id: readComponentId(payload) },
    expected: 'platform:read'
  }),
  getListingBriefs: (payload) => ({
    channel: 'listing:briefs',
    req: { ids: readComponentIds(payload) },
    expected: 'platform:read'
  }),
  getListingRows: (payload) => ({
    channel: 'listing:rows',
    req: { ids: readComponentIds(payload) },
    expected: 'platform:read'
  }),
  getListingFeedback: (payload) => ({
    channel: 'listing:feedback',
    req: { id: readComponentId(payload) },
    expected: 'platform:read'
  }),
  getEditorItem: (payload) => ({
    channel: 'editor:item',
    req: { id: readComponentId(payload) },
    expected: 'platform:read'
  }),
  saveEditorItem: (payload) => ({
    channel: 'editor:save',
    req: asRecord(payload),
    expected: 'platform:write'
  }),
  getDeveloperOverview: () => ({
    channel: 'developer:overview',
    req: null,
    expected: 'platform:read'
  })
}

/** 处理 Worker 发来的 `platform.*` 宿主能力调用。 */
export async function handlePlatformCall(input: {
  readonly platformApi: PluginsPlatformPort | undefined
  readonly logger: Logger
  readonly record: PersistedPluginRecord
  readonly method: string
  readonly payload: unknown
}): Promise<unknown> {
  if (input.method === 'listChannels') return PLATFORM_CHANNEL_LIST
  const generic = resolveGenericCall(input.method, input.payload)
  if (generic) return invokeChecked(input, generic)
  if (Object.hasOwn(SHORTHAND_RESOLVERS, input.method)) {
    const resolver = SHORTHAND_RESOLVERS[input.method]
    if (resolver) return invokeChecked(input, resolver(input.payload))
  }
  throw new Error(`不支持的 platform 方法：${input.method}`)
}
