/** MCP 服务的用例：开关与端口、访问令牌、工具权限、调用确认与 Agent 配置。 */
import { fail, ok, type Result } from '@workbench/shared'
import type { McpOverview, McpPermission, McpToolView, McpTransport } from '../../../shared/dto/mcp'
import { createAgentsService, genericConfig, type AgentsService } from './agents'
import type { Approvals } from './mcp.approval'
import {
  applySettings,
  createMcpContext,
  ensureToken,
  overviewOf,
  renewToken,
  saveSettings,
  urlOf,
  type McpCtx
} from './mcp.context'
import { choicesOf, isRestricted, toolViewOf } from './mcp.permissions'
import type { McpDeps } from './mcp.ports'
import { MCP_TOOLS } from './tools'

export interface McpService {
  start(): Promise<void>
  stop(): Promise<void>
  overview(): McpOverview
  setEnabled(enabled: boolean): Promise<McpOverview>
  setUnrestricted(unrestricted: boolean): Promise<McpOverview>
  setPort(port: number): Promise<McpOverview>
  rotateToken(): Promise<McpOverview>
  copyConfig(transport: McpTransport): Promise<null>
  tools(): readonly McpToolView[]
  setPermission(
    names: readonly string[],
    permission: McpPermission
  ): Promise<Result<readonly McpToolView[]>>
  resetPermissions(): Promise<readonly McpToolView[]>
  readonly agents: AgentsService
  readonly approvals: Pick<Approvals, 'pending' | 'answer'>
}

const toolViews = (ctx: McpCtx) =>
  MCP_TOOLS.map((tool) =>
    toolViewOf(tool, ctx.state.settings.permissions, ctx.state.settings.unrestricted)
  )

/** 关闭强制解禁时，把受限工具曾经设过的 allow 收回为默认权限。 */
function clampPermissions(
  saved: Readonly<Record<string, McpPermission>>
): Record<string, McpPermission> {
  const next: Record<string, McpPermission> = { ...saved }
  for (const tool of MCP_TOOLS) {
    if (isRestricted(tool) && next[tool.name] === 'allow') delete next[tool.name]
  }
  return next
}

async function setPermission(
  ctx: McpCtx,
  names: readonly string[],
  permission: McpPermission
): Promise<Result<readonly McpToolView[]>> {
  const unrestricted = ctx.state.settings.unrestricted
  const tools = names.map((name) => MCP_TOOLS.find((t) => t.name === name))
  if (tools.some((t) => !t || !choicesOf(t, unrestricted).includes(permission))) {
    return fail('invalid', '工具不存在或不支持这个权限', { code: 'mcp_permission_invalid' })
  }
  const changes = Object.fromEntries(names.map((name) => [name, permission]))
  await saveSettings(ctx, (file) => ({ ...file, permissions: { ...file.permissions, ...changes } }))
  ctx.runtime.toolsChanged()
  return ok(toolViews(ctx))
}

export function createMcpService(deps: McpDeps): McpService {
  const ctx = createMcpContext(deps)
  return {
    async start() {
      ctx.state.settings = await deps.store.read()
      if (ctx.state.settings.enabled) await applySettings(ctx)
    },
    async stop() {
      ctx.stopPublish()
      ctx.approvals.clear()
      await ctx.runtime.stop()
    },
    overview: () => overviewOf(ctx),
    async setEnabled(enabled) {
      await saveSettings(ctx, (file) => ({ ...file, enabled }))
      return applySettings(ctx)
    },
    async setUnrestricted(unrestricted) {
      await saveSettings(ctx, (file) => ({
        ...file,
        unrestricted,
        permissions: unrestricted ? file.permissions : clampPermissions(file.permissions)
      }))
      if (unrestricted) ctx.approvals.clear()
      ctx.runtime.toolsChanged()
      const next = overviewOf(ctx)
      deps.publish('mcp:changed', next)
      deps.logger.warn('mcp', unrestricted ? '已开启强制解禁权限' : '已关闭强制解禁权限')
      return next
    },
    async setPort(port) {
      await saveSettings(ctx, (file) => ({ ...file, port }))
      return applySettings(ctx)
    },
    async rotateToken() {
      await renewToken(ctx)
      ctx.approvals.clear()
      ctx.runtime.dropSessions()
      deps.logger.info('mcp', '已更换访问令牌')
      return overviewOf(ctx)
    },
    async copyConfig(transport) {
      const server = { url: urlOf(ctx), token: await ensureToken(ctx), bridge: deps.bridge }
      deps.writeClipboard(genericConfig(server, transport))
      return null
    },
    tools: () => toolViews(ctx),
    setPermission: (names, permission) => setPermission(ctx, names, permission),
    async resetPermissions() {
      await saveSettings(ctx, (file) => ({ ...file, permissions: {} }))
      ctx.runtime.toolsChanged()
      return toolViews(ctx)
    },
    agents: createAgentsService({
      dirs: deps.dirs,
      server: async () => ({ url: urlOf(ctx), token: await ensureToken(ctx), bridge: deps.bridge })
    }),
    approvals: ctx.approvals
  }
}
