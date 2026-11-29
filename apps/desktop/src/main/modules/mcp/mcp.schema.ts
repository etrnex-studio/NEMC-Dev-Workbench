/** MCP 设置文件（userData/mcp.json）与 IPC 输入的校验。 */
import { z } from 'zod'
import { MCP_PERMISSIONS } from '../../../shared/dto/mcp'

/** 默认端口：避开常见开发服务与 Windows 的动态端口段（49152 起）。 */
const DEFAULT_PORT = 42619

const toolName = z.string().regex(/^[a-z][a-z0-9_]{0,63}$/)
const port = z.number().int().min(1024).max(49151)

export const mcpFileSchema = z.object({
  version: z.literal(1),
  enabled: z.boolean(),
  unrestricted: z.boolean().default(false),
  port,
  permissions: z.record(toolName, z.enum(MCP_PERMISSIONS))
})
export type McpFile = z.infer<typeof mcpFileSchema>

export const emptyMcpFile = (): McpFile => ({
  version: 1,
  enabled: false,
  unrestricted: false,
  port: DEFAULT_PORT,
  permissions: {}
})

export const enabledSchema = z.object({ enabled: z.boolean() }).strict()
export const unrestrictedSchema = z.object({ unrestricted: z.boolean() }).strict()
export const portSchema = z.object({ port }).strict()
export const transportSchema = z.object({ transport: z.enum(['http', 'stdio']) }).strict()
export const permissionSchema = z
  .object({ tools: z.array(toolName).min(1).max(300), permission: z.enum(MCP_PERMISSIONS) })
  .strict()
export const agentSchema = z.object({ id: z.string().regex(/^[a-z][a-z0-9-]{0,31}$/) }).strict()
export const answerSchema = z.object({ id: z.string().uuid(), allow: z.boolean() }).strict()
