/** Worker 侧宿主能力代理构造器：将插件对 api.* 的调用转发为版本化 JSON-RPC 请求。 */
import type {
  PluginHostApi,
  PluginPermission,
  PluginPlatformChannelInfo,
  PluginRpcCapability,
  PluginSidecarHandle,
  PluginSidecarOutputChunk,
  PluginTestingLaunchContext,
  ProjectSnapshot,
  TestInstanceInfo
} from '@workbench/plugin-contract'

export interface PluginInitPayload {
  readonly pluginId: string
  readonly version: string
  readonly entryPath: string
  readonly dataDir: string
  readonly grantedPermissions: readonly PluginPermission[]
}

export type HostInvoker = <T = unknown>(
  cap: PluginRpcCapability,
  method: string,
  payload?: unknown
) => Promise<T>

export interface HostApiSubscriptions {
  readonly launchHooks: Set<(ctx: PluginTestingLaunchContext) => Promise<void> | void>
  readonly taskCancelHandlers: Map<string, Set<() => void | Promise<void>>>
  readonly sidecarOutputHandlers: Map<string, Set<(chunk: PluginSidecarOutputChunk) => void>>
}

function addSubscribedHandler<K, V>(map: Map<K, Set<V>>, key: K, handler: V): () => void {
  const bucket = map.get(key) ?? new Set<V>()
  bucket.add(handler)
  map.set(key, bucket)
  return () => {
    const current = map.get(key)
    if (!current) return
    current.delete(handler)
    if (current.size === 0) map.delete(key)
  }
}

function createProjectsHostApi(invoke: HostInvoker): PluginHostApi['projects'] {
  return {
    getSnapshot: (projectId) =>
      invoke<ProjectSnapshot | null>('projects', 'getSnapshot', { projectId }),
    list: () => invoke<readonly ProjectSnapshot[]>('projects', 'list'),
    listAssets: (projectId, filter) => invoke('projects', 'listAssets', { projectId, filter }),
    resolveAssetMedia: (projectId, relativePath) =>
      invoke('projects', 'resolveAssetMedia', { projectId, relativePath })
  }
}

function createPlatformHostApi(invoke: HostInvoker): PluginHostApi['platform'] {
  return {
    listChannels: () => invoke<readonly PluginPlatformChannelInfo[]>('platform', 'listChannels'),
    call: <T = unknown>(channel: string, payload?: unknown) =>
      invoke<T>('platform', 'call', { channel, payload }),
    read: <T = unknown>(channel: string, payload?: unknown) =>
      invoke<T>('platform', 'read', { channel, payload }),
    write: <T = unknown>(channel: string, payload?: unknown) =>
      invoke<T>('platform', 'write', { channel, payload }),
    publish: <T = unknown>(channel: string, payload?: unknown) =>
      invoke<T>('platform', 'publish', { channel, payload }),
    listListings: <T = unknown>(query?: Readonly<Record<string, unknown>>) =>
      invoke<T>('platform', 'listListings', query ?? {}),
    getListingDetail: <T = unknown>(componentId: string) =>
      invoke<T>('platform', 'getListingDetail', { id: componentId }),
    getItemDetail: <T = unknown>(componentId: string) =>
      invoke<T>('platform', 'getItemDetail', { id: componentId }),
    getListingBriefs: <T = unknown>(componentIds: readonly string[]) =>
      invoke<T>('platform', 'getListingBriefs', { ids: componentIds }),
    getListingRows: <T = unknown>(componentIds: readonly string[]) =>
      invoke<T>('platform', 'getListingRows', { ids: componentIds }),
    getListingFeedback: <T = unknown>(componentId: string) =>
      invoke<T>('platform', 'getListingFeedback', { id: componentId }),
    getEditorItem: <T = unknown>(componentId: string) =>
      invoke<T>('platform', 'getEditorItem', { id: componentId }),
    saveEditorItem: <T = unknown>(request: Readonly<Record<string, unknown>>) =>
      invoke<T>('platform', 'saveEditorItem', request),
    getDeveloperOverview: <T = unknown>() => invoke<T>('platform', 'getDeveloperOverview')
  }
}

function createTasksHostApi(
  subs: HostApiSubscriptions,
  invoke: HostInvoker
): PluginHostApi['tasks'] {
  return {
    start: (spec) => invoke('tasks', 'start', spec),
    progress: (taskId, patch) => invoke('tasks', 'progress', { taskId, patch }),
    log: (taskId, line) => invoke('tasks', 'log', { taskId, line }),
    finish: (taskId, outcome) => invoke('tasks', 'finish', { taskId, outcome }),
    onCancel: (taskId, cb) => addSubscribedHandler(subs.taskCancelHandlers, taskId, cb)
  }
}

function createUiHostApi(invoke: HostInvoker): PluginHostApi['ui'] {
  return {
    setViewSchema: (viewId, schema) => invoke('ui', 'setViewSchema', { viewId, schema }),
    postIframeMessage: (viewId, message) => invoke('ui', 'postIframeMessage', { viewId, message }),
    registerMediaArtifact: (filePath, mimeType, viewId) =>
      invoke('ui', 'registerMediaArtifact', { filePath, mimeType, ...(viewId ? { viewId } : {}) }),
    renderOffscreenHtml: (input) => invoke('ui', 'renderOffscreenHtml', input),
    createOffscreenSession: (input) => invoke('ui', 'createOffscreenSession', input),
    renderOffscreenFrame: (sessionId, frameContext) =>
      invoke('ui', 'renderOffscreenFrame', {
        sessionId,
        ...(frameContext ? { frameContext } : {})
      }),
    destroyOffscreenSession: (sessionId) => invoke('ui', 'destroyOffscreenSession', { sessionId })
  }
}

export function createWorkerHostApi(input: {
  readonly init: PluginInitPayload
  readonly invoke: HostInvoker
  readonly subs: HostApiSubscriptions
}): PluginHostApi {
  const { init, invoke, subs } = input
  const perms = new Set<PluginPermission>(init.grantedPermissions)
  return {
    context: {
      pluginId: init.pluginId,
      version: init.version,
      dataDir: init.dataDir,
      sharedDir: (toolId, version) =>
        invoke<string | null>('context', 'sharedDir', { toolId, version }),
      capabilities: { has: (cap) => perms.has(cap), list: () => [...perms] }
    },
    projects: createProjectsHostApi(invoke),
    platform: createPlatformHostApi(invoke),
    testing: {
      listInstances: () => invoke<readonly TestInstanceInfo[]>('testing', 'listInstances'),
      mcdkBridge: {
        callTool: (instanceId, tool, args) =>
          invoke('testing', 'mcdkBridge.callTool', { instanceId, tool, args }),
        executeCode: (instanceId, side, code) =>
          invoke('testing', 'mcdkBridge.executeCode', { instanceId, side, code })
      },
      registerLaunchHook: (hook) => {
        subs.launchHooks.add(hook)
        return () => subs.launchHooks.delete(hook)
      }
    },
    tasks: createTasksHostApi(subs, invoke),
    ui: createUiHostApi(invoke),
    sidecar: {
      spawn: (specId: string, args?: readonly string[]) =>
        invoke<PluginSidecarHandle>('sidecar', 'spawn', { specId, args }),
      kill: (handleId: string) => invoke<void>('sidecar', 'kill', { handleId }),
      onOutput: (handleId, cb) => addSubscribedHandler(subs.sidecarOutputHandlers, handleId, cb)
    },
    storage: {
      getState: <T = unknown>(key: string) => invoke<T | undefined>('storage', 'getState', { key }),
      setState: (key: string, val: unknown) =>
        invoke<void>('storage', 'setState', { key, value: val })
    }
  }
}
