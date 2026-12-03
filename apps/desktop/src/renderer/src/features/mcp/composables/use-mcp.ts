import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import type {
  AgentCliPatch,
  McpAgentView,
  McpExposureMode,
  McpOverview,
  McpPermission,
  McpToolView,
  McpTransport
} from '../../../../../shared/dto/mcp'
import { useConfirm } from '../../../composables/use-confirm'
import { useRequest } from '../../../composables/use-request'
import { subscribe } from '../../../ipc/client'
import { mcpApi } from '../mcp-api'

/** MCP 服务：开关、端口与令牌；已连接的 Agent 随主进程推送刷新。改端口、换令牌返回是否成功（Agent 的配置随之过期）。 */
export function useMcpServer() {
  const { run } = useRequest()
  const { t } = useI18n()
  const confirm = useConfirm()
  const overview = shallowRef<McpOverview | null>(null)
  const busy = ref(false)
  const off = subscribe('mcp:changed', (next) => (overview.value = next))
  onBeforeUnmount(off)

  /** 返回是否成功。 */
  async function apply(call: () => ReturnType<typeof mcpApi.overview>, done?: string) {
    busy.value = true
    try {
      const next = await run(call, done)
      overview.value = next ?? overview.value
      return next !== undefined
    } finally {
      busy.value = false
    }
  }

  async function rotateToken(): Promise<boolean> {
    const yes = await confirm({
      title: t('mcp.server.rotate'),
      content: t('mcp.server.rotateConfirm'),
      positiveText: t('mcp.server.rotate')
    })
    return yes && (await apply(mcpApi.rotateToken, t('mcp.server.rotated')))
  }

  return {
    overview,
    busy,
    load: () => apply(mcpApi.overview),
    setEnabled: (enabled: boolean) => apply(() => mcpApi.setEnabled(enabled)),
    setUnrestricted: (unrestricted: boolean) =>
      apply(
        () => mcpApi.setUnrestricted(unrestricted),
        t(unrestricted ? 'mcp.unrestricted.enabledToast' : 'mcp.unrestricted.disabledToast')
      ),
    setExposureMode: (mode: McpExposureMode) =>
      apply(() => mcpApi.setExposureMode(mode), t('mcp.server.exposureModeSaved')),
    setPort: (port: number) => apply(() => mcpApi.setPort(port), t('mcp.server.portSaved')),
    rotateToken,
    copyConfig: (transport: McpTransport) =>
      void run(() => mcpApi.copyConfig(transport), t('mcp.server.copied'))
  }
}

/** Agent 与 CLI 接入：写入/移除 MCP 配置、标记编辑器可用 CLI、探测版本与自定义路径。 */
export function useMcpAgents() {
  const { run } = useRequest()
  const { t } = useI18n()
  const agents = shallowRef<readonly McpAgentView[] | null>(null)
  const working = ref<string | null>(null)

  async function act(
    id: string,
    call: () => ReturnType<typeof mcpApi.agents>,
    done?: string
  ): Promise<void> {
    working.value = id
    try {
      agents.value = (await run(call, done)) ?? agents.value
    } finally {
      working.value = null
    }
  }

  return {
    agents,
    working,
    load: async () => void (agents.value = (await run(mcpApi.agents)) ?? agents.value),
    install: (agent: McpAgentView) =>
      act(
        agent.id,
        () => mcpApi.install(agent.id),
        t('mcp.agents.installed', { name: agent.name })
      ),
    installAndMark: (agent: McpAgentView) =>
      act(
        agent.id,
        () => mcpApi.installAndMark(agent.id),
        t('mcp.agents.installedAndMarked', { name: agent.name })
      ),
    remove: (agent: McpAgentView) =>
      act(agent.id, () => mcpApi.remove(agent.id), t('mcp.agents.removed', { name: agent.name })),
    setCli: (agent: McpAgentView, patch: Omit<AgentCliPatch, 'id'>, toast?: string) =>
      act(agent.id, () => mcpApi.setCli({ id: agent.id, ...patch }), toast),
    probeCli: (agent: McpAgentView) =>
      act(agent.id, () => mcpApi.probeCli(agent.id), t('mcp.agents.probed', { name: agent.name }))
  }
}

/** 工具与权限：改动立即保存，已连接的 Agent 会收到工具列表变化。 */
export function useMcpTools() {
  const { run } = useRequest()
  const confirm = useConfirm()
  const { t } = useI18n()
  const tools = shallowRef<readonly McpToolView[] | null>(null)
  const set = (next: readonly McpToolView[] | undefined) => (tools.value = next ?? tools.value)

  async function reset(): Promise<void> {
    const yes = await confirm({
      title: t('mcp.tools.reset'),
      content: t('mcp.tools.resetConfirm'),
      positiveText: t('mcp.tools.reset')
    })
    if (yes) set(await run(mcpApi.resetPermissions))
  }

  return {
    tools,
    load: async () => set(await run(mcpApi.tools)),
    setPermission: async (names: readonly string[], permission: McpPermission) =>
      set(await run(() => mcpApi.setPermission(names, permission))),
    reset
  }
}
