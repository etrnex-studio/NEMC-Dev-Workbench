/** 工具的描述与调用结果（MCP 的 tools/list 与 tools/call）。 */

/** 工具的行为提示，客户端用来决定是否需要用户确认；不能代替服务端自己的权限检查。 */
export interface ToolAnnotations {
  readonly readOnlyHint?: boolean
  readonly destructiveHint?: boolean
  readonly idempotentHint?: boolean
  readonly openWorldHint?: boolean
}

export interface ToolDescriptor {
  readonly name: string
  readonly title: string
  readonly description: string
  /** JSON Schema（type 为 object）。 */
  readonly inputSchema: Readonly<Record<string, unknown>>
  readonly annotations?: ToolAnnotations
}

export type ToolContent =
  | { readonly type: 'text'; readonly text: string }
  | { readonly type: 'image'; readonly data: string; readonly mimeType: string }

export interface ToolResult {
  readonly content: readonly ToolContent[]
  /** 工具执行失败：说明写在 content 里，交给模型自己处理，而不是作为协议错误。 */
  readonly isError?: boolean
}

export const textResult = (text: string): ToolResult => ({ content: [{ type: 'text', text }] })

export const errorResult = (text: string): ToolResult => ({
  content: [{ type: 'text', text }],
  isError: true
})
