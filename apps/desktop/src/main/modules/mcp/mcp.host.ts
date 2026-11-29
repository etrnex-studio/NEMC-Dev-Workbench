/** 工具的执行：只列出未停用的工具；调用时检查权限、校验参数、需要时等用户确认，再执行并记日志（不记参数）。 */
import { fail, isOk } from '@workbench/shared'
import {
  errorResult,
  type McpClient,
  type ToolDescriptor,
  type ToolResult
} from '@workbench/mcp-server'
import type { McpCallView, McpPermission } from '../../../shared/dto/mcp'
import type { Logger } from '../../infra/logger'
import { argsOf, type ApprovalAnswer, type Approvals } from './mcp.approval'
import { describeIssues, descriptorOf, renderOutput, type McpTool, type ToolContext } from './tools'

export interface ToolHostDeps {
  readonly tools: readonly McpTool[]
  readonly permission: (tool: McpTool) => McpPermission
  /** 强制解禁权限开启时跳过主界面确认弹窗，直接执行未停用的工具。 */
  readonly unrestricted?: () => boolean
  readonly approvals: Approvals
  /** 当前开发者账号：确认框显示它，确认期间切换了账号时不执行。 */
  readonly identity: () => Promise<{ platformKey: string; name: string } | null>
  readonly ctx: ToolContext
  /** 每次调用结束后记下结果（不含参数与输出）。 */
  readonly record: (call: McpCallView) => void
  readonly logger: Logger
}

export interface ToolHost {
  list(): readonly ToolDescriptor[]
  call(call: { name: string; args: unknown; client: McpClient | null }): Promise<ToolResult | null>
}

const DISABLED = '这个工具已在 NEMC Workbench 中停用。'

type Answer = ApprovalAnswer | 'accountChanged'

const OUTCOMES = {
  deny: 'denied',
  timeout: 'timeout',
  busy: 'busy',
  accountChanged: 'accountChanged'
} as const

const REFUSED: Record<Exclude<Answer, 'allow'>, string> = {
  deny: '用户在 NEMC Workbench 中拒绝了这次调用。不要重试，向用户说明并询问接下来怎么做。',
  timeout:
    '等待用户在 NEMC Workbench 中确认超时，调用没有执行。需要时请用户留意工作台的确认弹窗后再试。',
  busy: '已有多个调用在等待用户确认，这次没有执行。请等用户处理完再试。',
  accountChanged:
    '等待确认期间 NEMC Workbench 切换了开发者账号，调用没有执行。需要时请向用户说明，在当前账号下重新发起。'
}

export function createToolHost(deps: ToolHostDeps): ToolHost {
  const entries = deps.tools.map((tool) => ({ tool, descriptor: descriptorOf(tool) }))
  const byName = new Map(entries.map((e) => [e.tool.name, e.tool]))
  const who = (client: McpClient | null) => client?.name ?? '未知客户端'

  /** 用户确认的是发起时那个账号下的调用：确认期间切换了账号就不执行。 */
  async function approve(
    tool: McpTool,
    args: Record<string, unknown>,
    client: McpClient | null
  ): Promise<Answer> {
    if (deps.unrestricted?.() || deps.permission(tool) !== 'ask') return 'allow'
    const before = await deps.identity()
    const answer = await deps.approvals.ask({
      tool: tool.name,
      risk: tool.risk,
      client: client?.name ?? null,
      account: before?.name ?? null,
      args: argsOf(args)
    })
    if (answer !== 'allow') return answer
    const after = await deps.identity()
    return after?.platformKey === before?.platformKey ? 'allow' : 'accountChanged'
  }

  /** 检查权限与参数、等确认，再执行；返回给模型的结果与记录用的结果分类。 */
  async function invoke(tool: McpTool, args: unknown, client: McpClient | null) {
    if (deps.permission(tool) === 'deny') {
      return { outcome: 'disabled' as const, result: errorResult(DISABLED) }
    }
    const parsed = tool.schema.safeParse(args ?? {})
    if (!parsed.success) {
      return { outcome: 'invalid' as const, result: errorResult(describeIssues(parsed.error)) }
    }
    const answer = await approve(tool, parsed.data, client)
    if (answer !== 'allow') {
      return { outcome: OUTCOMES[answer], result: errorResult(REFUSED[answer]) }
    }
    const output = await tool.run(parsed.data, deps.ctx).catch((error: unknown) => {
      deps.logger.error('mcp', `${tool.name} 执行失败：${String(error)}`)
      return fail('internal', '工具执行时发生内部错误')
    })
    return {
      outcome: isOk(output) ? ('ok' as const) : ('failed' as const),
      result: renderOutput(output)
    }
  }

  return {
    list: () => entries.filter((e) => deps.permission(e.tool) !== 'deny').map((e) => e.descriptor),
    async call({ name, args, client }) {
      const tool = byName.get(name)
      if (!tool) return null
      const at = Date.now()
      const { outcome, result } = await invoke(tool, args, client)
      const ms = Date.now() - at
      deps.logger.info('mcp', `${who(client)} 调用 ${name}：${outcome}，${ms} ms`)
      deps.record({ at, client: client?.name ?? null, tool: name, outcome, ms })
      return result
    }
  }
}
