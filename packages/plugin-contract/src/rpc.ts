/** 插件宿主与 Worker 之间版本化 JSON-RPC v1 信封及宿主回调能力描述符。 */
import type {
  PluginProjectAssetEntry,
  ProjectAssetFilter,
  ProjectSnapshot,
  TaskUpdate,
  TestInstanceInfo
} from './dto'
import type { PluginPermission } from './lifecycle'
import type { DeclarativeNode } from './ui-schema'
import { isNonEmptyString, isRecord } from './validate-helpers'

export const PLUGIN_RPC_VERSION = 1

export const PLUGIN_RPC_CAPABILITIES = [
  'context',
  'projects',
  'platform',
  'testing',
  'tasks',
  'ui',
  'sidecar',
  'storage',
  'lifecycle',
  'panel'
] as const

export type PluginRpcCapability = (typeof PLUGIN_RPC_CAPABILITIES)[number]
export type PluginRpcKind = 'request' | 'response' | 'event'

export interface PluginRpcError {
  readonly code: string
  readonly message: string
  readonly data?: unknown
}

export interface PluginRpcRequest {
  readonly v: 1
  readonly id: string
  readonly kind: 'request'
  readonly capability: PluginRpcCapability
  readonly method: string
  readonly payload?: unknown
}

export interface PluginRpcResponse {
  readonly v: 1
  readonly id: string
  readonly kind: 'response'
  readonly capability: PluginRpcCapability
  readonly method: string
  readonly payload?: unknown
  readonly error?: PluginRpcError
}

export interface PluginRpcEvent {
  readonly v: 1
  readonly id: string
  readonly kind: 'event'
  readonly capability: PluginRpcCapability
  readonly method: string
  readonly payload?: unknown
}

export type PluginRpcMessage = PluginRpcRequest | PluginRpcResponse | PluginRpcEvent

const CAPABILITY_SET: ReadonlySet<string> = new Set(PLUGIN_RPC_CAPABILITIES)
const KINDS_SET: ReadonlySet<string> = new Set(['request', 'response', 'event'])

export function isPluginRpcMessage(raw: unknown): raw is PluginRpcMessage {
  if (!isRecord(raw)) return false
  if (raw['v'] !== PLUGIN_RPC_VERSION) return false
  if (!isNonEmptyString(raw['id']) || !isNonEmptyString(raw['method'])) return false
  if (typeof raw['kind'] !== 'string' || !KINDS_SET.has(raw['kind'])) return false
  return typeof raw['capability'] === 'string' && CAPABILITY_SET.has(raw['capability'])
}

export interface PluginContextApi {
  readonly pluginId: string
  readonly version: string
  readonly dataDir: string
  sharedDir(toolId: string, version: string): Promise<string | null>
  readonly capabilities: {
    has(cap: PluginPermission): boolean
    list(): readonly PluginPermission[]
  }
}

export interface PluginProjectsApi {
  getSnapshot(projectId: string): Promise<ProjectSnapshot | null>
  list(): Promise<readonly ProjectSnapshot[]>
  listAssets(
    projectId: string,
    filter?: ProjectAssetFilter
  ): Promise<readonly PluginProjectAssetEntry[]>
  resolveAssetMedia(projectId: string, relativePath: string): Promise<string | null>
}

export interface PluginTestingLaunchContext {
  readonly projectId: string
  readonly saveId: string
  readonly isolation: 'full' | 'worlds' | 'none'
}

export interface PluginTestingApi {
  listInstances(): Promise<readonly TestInstanceInfo[]>
  readonly mcdkBridge: {
    callTool(
      instanceId: string,
      tool: string,
      args?: Readonly<Record<string, unknown>>
    ): Promise<unknown>
    executeCode(instanceId: string, side: 'client' | 'server', code: string): Promise<unknown>
  }
  registerLaunchHook(hook: (ctx: PluginTestingLaunchContext) => Promise<void> | void): () => void
}

export interface PluginTaskStartSpec {
  readonly title: string
  readonly detail?: string
  readonly viewId?: string
}

export type PluginTaskPatch = Partial<
  Pick<TaskUpdate, 'progress' | 'detail' | 'rateText' | 'title'>
>

export interface PluginTaskFinishOutcome {
  readonly status: 'completed' | 'failed' | 'cancelled'
  readonly detail?: string
}

export interface PluginTasksApi {
  start(spec: PluginTaskStartSpec): Promise<string>
  progress(taskId: string, patch: PluginTaskPatch): Promise<void>
  log(taskId: string, line: string): Promise<void>
  finish(taskId: string, outcome: PluginTaskFinishOutcome): Promise<void>
  onCancel(taskId: string, cb: () => void | Promise<void>): () => void
}

export interface PluginOffscreenRenderInput {
  readonly html: string
  readonly width: number
  readonly height: number
  readonly transparent?: boolean
  readonly frameContext?: Readonly<Record<string, unknown>>
}

export interface PluginOffscreenSessionInput {
  readonly html: string
  readonly width: number
  readonly height: number
  readonly transparent?: boolean
}

export interface PluginOffscreenFrameResult {
  readonly pngBase64: string
  readonly width: number
  readonly height: number
}

export interface PluginUiApi {
  setViewSchema(viewId: string, schema: DeclarativeNode): Promise<void>
  postIframeMessage(viewId: string, msg: unknown): Promise<void>
  registerMediaArtifact(filePath: string, mimeType: string, viewId?: string): Promise<string>
  renderOffscreenHtml?(input: PluginOffscreenRenderInput): Promise<PluginOffscreenFrameResult>
  createOffscreenSession?(
    input: PluginOffscreenSessionInput
  ): Promise<{ readonly sessionId: string }>
  renderOffscreenFrame?(
    sessionId: string,
    frameContext?: Readonly<Record<string, unknown>>
  ): Promise<PluginOffscreenFrameResult>
  destroyOffscreenSession?(sessionId: string): Promise<void>
}

export interface PluginSidecarHandle {
  readonly handleId: string
  readonly pid: number
}

export interface PluginSidecarOutputChunk {
  readonly stream: 'stdout' | 'stderr'
  readonly text: string
}

export interface PluginSidecarApi {
  spawn(specId: string, args?: readonly string[]): Promise<PluginSidecarHandle>
  kill(handleId: string): Promise<void>
  onOutput(handleId: string, cb: (chunk: PluginSidecarOutputChunk) => void): () => void
}

export interface PluginStorageApi {
  getState<T = unknown>(key: string): Promise<T | undefined>
  setState(key: string, val: unknown): Promise<void>
}

export type PluginPlatformPermission = 'platform:read' | 'platform:write' | 'platform:publish'

export interface PluginPlatformChannelInfo {
  readonly channel: string
  readonly permission: PluginPlatformPermission
  readonly risk: 'medium' | 'high'
}

/**
 * 宿主代理的开发者平台能力：经当前已登录会话访问网易开发者平台数据与操作，
 * 绝不暴露 Cookie、令牌或 secrets.json，按通道细粒度校验 platform:read / platform:write / platform:publish。
 */
export interface PluginPlatformApi {
  /** 列出当前宿主允许插件调用的全部平台通道及其所需权限与风险等级。 */
  listChannels(): Promise<readonly PluginPlatformChannelInfo[]>
  /** 通用平台通道调用，宿主按通道所属分类自动校验对应平台权限。 */
  call<T = unknown>(channel: string, payload?: unknown): Promise<T>
  /** 显式只读调用，仅允许属于 platform:read 的通道。 */
  read<T = unknown>(channel: string, payload?: unknown): Promise<T>
  /** 显式写入调用，仅允许属于 platform:write 的通道（高风险）。 */
  write<T = unknown>(channel: string, payload?: unknown): Promise<T>
  /** 显式审核/上架/删除/资金/成员权限类调用，仅允许属于 platform:publish 的通道（高风险）。 */
  publish<T = unknown>(channel: string, payload?: unknown): Promise<T>
  /** 获取上架组件列表（默认拉取全部状态分页，对应 listing:list）。 */
  listListings<T = unknown>(query?: Readonly<Record<string, unknown>>): Promise<T>
  /** 获取单个组件远端详情（对应 listing:detail）。 */
  getListingDetail<T = unknown>(componentId: string): Promise<T>
  /** getListingDetail 别名，便于直接按组件 ID 拉取远端详情。 */
  getItemDetail<T = unknown>(componentId: string): Promise<T>
  /** 批量获取组件简要信息（对应 listing:briefs）。 */
  getListingBriefs<T = unknown>(componentIds: readonly string[]): Promise<T>
  /** 批量获取组件在上架列表中的行（对应 listing:rows）。 */
  getListingRows<T = unknown>(componentIds: readonly string[]): Promise<T>
  /** 获取组件审核反馈（对应 listing:feedback）。 */
  getListingFeedback<T = unknown>(componentId: string): Promise<T>
  /** 获取编辑器完整组件数据（对应 editor:item）。 */
  getEditorItem<T = unknown>(componentId: string): Promise<T>
  /** 保存组件编辑内容（需 platform:write，对应 editor:save）。 */
  saveEditorItem<T = unknown>(request: Readonly<Record<string, unknown>>): Promise<T>
  /** 获取开发者中心总览（对应 developer:overview）。 */
  getDeveloperOverview<T = unknown>(): Promise<T>
}

export interface PluginHostApi {
  readonly context: PluginContextApi
  readonly projects: PluginProjectsApi
  readonly platform: PluginPlatformApi
  readonly testing: PluginTestingApi
  readonly tasks: PluginTasksApi
  readonly ui: PluginUiApi
  readonly sidecar: PluginSidecarApi
  readonly storage: PluginStorageApi
}
