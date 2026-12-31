/** 工具的定义方式：zod 描述参数（同时生成 JSON Schema），run 经进程内的 IPC 路由完成工作。 */
import { z } from 'zod'
import type { PluginMcpToolTier, PluginTrustLevel } from '@workbench/plugin-contract'
import { isOk, type Failure, type Result } from '@workbench/shared'
import {
  errorResult,
  textResult,
  type ToolContent,
  type ToolDescriptor,
  type ToolResult
} from '@workbench/mcp-server'
import type { McpApprovalView, McpRisk, McpToolGroup } from '../../../../shared/dto/mcp'
import type { PluginInstallSourceKind } from '../../../../shared/dto/plugins'
import type { CallRoute } from '../../../ipc/router'

export type ApprovalArgs = McpApprovalView['args']

export interface ToolContext {
  readonly call: CallRoute
}

const RICH_OUTPUT = Symbol('mcp-rich-output')

export interface RichToolValue {
  readonly [RICH_OUTPUT]: true
  readonly content: readonly ToolContent[]
}

/** 返回自定义内容块（例如文本附带游戏截图图片块）。 */
export const richResult = (content: readonly ToolContent[]): RichToolValue => ({
  [RICH_OUTPUT]: true,
  content
})

const isRichValue = (value: unknown): value is RichToolValue =>
  typeof value === 'object' && value !== null && RICH_OUTPUT in value

/** 成功时的值转成 JSON 文本（字符串原样，或 richResult 自定义内容块）；失败时把说明交给模型。 */
export type ToolOutput = Result<unknown>

export interface McpTool {
  readonly name: string
  readonly group: McpToolGroup
  readonly risk: McpRisk
  /** 高风险受限工具：未开启“强制解禁权限”时不能设为直接允许（platform 风险默认受限）。 */
  readonly restricted?: boolean
  readonly title: string
  readonly description: string
  readonly schema: z.ZodObject
  /** 外部动态工具直接提供的 JSON Schema（优先于 Zod schema 导出描述）。 */
  readonly rawInputSchema?: Record<string, unknown>
  /** 仅插件动态工具由宿主从已校验清单与安装记录只读注入。 */
  readonly pluginRawDescription?: string
  readonly pluginId?: string
  readonly pluginName?: string
  readonly pluginTrustLevel?: PluginTrustLevel
  readonly pluginSourceKind?: PluginInstallSourceKind
  readonly pluginHasGroups?: boolean
  readonly pluginGroupId?: string
  readonly pluginGroupTitle?: string
  readonly pluginGroupDescription?: string
  readonly pluginGroupOrder?: number
  readonly pluginTier?: PluginMcpToolTier
  readonly preflight?: (args: Record<string, unknown>, ctx: ToolContext) => Promise<Result<unknown>>
  readonly formatApprovalArgs?: (args: Record<string, unknown>, prepared?: unknown) => ApprovalArgs
  run(args: Record<string, unknown>, ctx: ToolContext, prepared?: unknown): Promise<ToolOutput>
}

interface ToolDef<S extends z.ZodRawShape, P = undefined> extends Omit<
  McpTool,
  'schema' | 'preflight' | 'formatApprovalArgs' | 'run'
> {
  readonly input: S
  readonly refine?: (args: z.infer<z.ZodObject<S>>, ctx: z.RefinementCtx) => void
  readonly preflight?: (args: z.infer<z.ZodObject<S>>, ctx: ToolContext) => Promise<Result<P>>
  readonly formatApprovalArgs?: (args: z.infer<z.ZodObject<S>>, prepared: P) => ApprovalArgs
  run(args: z.infer<z.ZodObject<S>>, ctx: ToolContext, prepared: P): Promise<ToolOutput>
}

export function defineTool<S extends z.ZodRawShape, P = undefined>(def: ToolDef<S, P>): McpTool {
  const { input, refine, preflight, formatApprovalArgs, run, ...meta } = def
  const base = z.object(input).strict()
  const schema = refine ? base.superRefine(refine) : base
  return {
    ...meta,
    schema,
    ...(preflight
      ? { preflight: (args, ctx) => preflight(args as z.infer<z.ZodObject<S>>, ctx) }
      : {}),
    ...(formatApprovalArgs
      ? {
          formatApprovalArgs: (args, prepared) =>
            formatApprovalArgs(args as z.infer<z.ZodObject<S>>, prepared as P)
        }
      : {}),
    run: (args, ctx, prepared) => run(args as z.infer<z.ZodObject<S>>, ctx, prepared as P)
  }
}

const ANNOTATIONS: Record<McpRisk, ToolDescriptor['annotations']> = {
  read: { readOnlyHint: true },
  local: { readOnlyHint: false, destructiveHint: false },
  write: { readOnlyHint: false, destructiveHint: true },
  platform: { readOnlyHint: false, destructiveHint: true, openWorldHint: true }
}

function inputSchemaOf(tool: McpTool): Record<string, unknown> {
  if (tool.rawInputSchema) {
    const { $schema: _draft, ...rest } = tool.rawInputSchema
    return rest
  }
  const { $schema: _draft, ...inputSchema } = z.toJSONSchema(tool.schema, {
    target: 'draft-7',
    io: 'input'
  }) as Record<string, unknown>
  return inputSchema
}

export function descriptorOf(tool: McpTool): ToolDescriptor {
  return {
    name: tool.name,
    title: tool.title,
    description: tool.description,
    inputSchema: inputSchemaOf(tool),
    annotations: ANNOTATIONS[tool.risk]
  }
}

function describeFailure(failure: Failure): string {
  if (failure.kind === 'unauthenticated') {
    return '开发者平台未登录或登录已失效：请用户在 NEMC Workbench 中登录后再试。'
  }
  const params = failure.params ? ` ${JSON.stringify(failure.params)}` : ''
  return `失败（${failure.code ?? failure.kind}）：${failure.message}${params}`
}

export function renderOutput(output: ToolOutput): ToolResult {
  if (!isOk(output)) return errorResult(describeFailure(output))
  const { value } = output
  if (isRichValue(value)) return { content: value.content }
  return textResult(typeof value === 'string' ? value : JSON.stringify(value, null, 2))
}

const MAX_DESCRIBE_ISSUES = 20
const MAX_DESCRIBE_CHARS = 2000
const MAX_LINE_CHARS = 300

const clampText = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max)}…` : text

/** 参数校验失败的说明：逐项列出路径与原因，便于模型修正后重试。 */
export function describeIssues(error: z.ZodError): string {
  const lines = error.issues
    .slice(0, MAX_DESCRIBE_ISSUES)
    .map((i) => clampText(`- ${i.path.join('.') || '(参数)'}：${i.message}`, MAX_LINE_CHARS))
  const suffix =
    error.issues.length > MAX_DESCRIBE_ISSUES ? `\n（共 ${error.issues.length} 项）` : ''
  return `参数不符合要求：\n${clampText(lines.join('\n'), MAX_DESCRIBE_CHARS - suffix.length)}${suffix}`
}
