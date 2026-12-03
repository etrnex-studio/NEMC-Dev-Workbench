/** MCP 设置文件（userData/mcp.json）与 IPC 输入的校验。 */
import { z } from 'zod'
import { MCP_EXPOSURE_MODES, MCP_PERMISSIONS } from '../../../shared/dto/mcp'

/** 默认端口：避开常见开发服务与 Windows 的动态端口段（49152 起）。 */
const DEFAULT_PORT = 42619

const toolName = z.string().regex(/^[a-z][a-z0-9_]{0,63}$/)
const agentId = z.string().regex(/^[a-z][a-z0-9-]{0,31}$/)
const port = z.number().int().min(1024).max(49151)

const customPathSchema = z
  .string()
  .trim()
  .max(1024)
  .refine((v) => !v || !/[\0\r\n]/.test(v), '路径包含非法控制字符')
  .refine((v) => !v || !/^[/\\]{2}/.test(v), '不允许使用网络共享或设备路径')
  .refine((v) => !v || /^(?:[A-Za-z]:[\\/]|\/)/.test(v), '请填写可执行文件的绝对路径')

const cliAgentPrefSchema = z.object({
  marked: z.boolean().default(false),
  customPath: z.string().max(1024).nullable().default(null)
})

const cliPrefsSchema = z.object({
  defaultId: agentId.nullable().default(null),
  agents: z.record(agentId, cliAgentPrefSchema).default({})
})
export type McpCliPrefs = z.infer<typeof cliPrefsSchema>

const emptyCliPrefs = (): McpCliPrefs => ({ defaultId: null, agents: {} })

export const mcpFileSchema = z.object({
  version: z.literal(1),
  enabled: z.boolean(),
  unrestricted: z.boolean().default(false),
  exposureMode: z.enum(MCP_EXPOSURE_MODES).default('compact'),
  port,
  permissions: z.record(toolName, z.enum(MCP_PERMISSIONS)),
  cli: cliPrefsSchema.default(emptyCliPrefs)
})
export type McpFile = z.infer<typeof mcpFileSchema>

export const emptyMcpFile = (): McpFile => ({
  version: 1,
  enabled: false,
  unrestricted: false,
  exposureMode: 'compact',
  port: DEFAULT_PORT,
  permissions: {},
  cli: emptyCliPrefs()
})

export const enabledSchema = z.object({ enabled: z.boolean() }).strict()
export const unrestrictedSchema = z.object({ unrestricted: z.boolean() }).strict()
export const exposureModeSchema = z.object({ mode: z.enum(MCP_EXPOSURE_MODES) }).strict()
export const portSchema = z.object({ port }).strict()
export const transportSchema = z.object({ transport: z.enum(['http', 'stdio']) }).strict()
export const permissionSchema = z
  .object({ tools: z.array(toolName).min(1).max(300), permission: z.enum(MCP_PERMISSIONS) })
  .strict()
export const agentSchema = z.object({ id: agentId }).strict()
export const agentCliPatchSchema = z
  .object({
    id: agentId,
    marked: z.boolean().optional(),
    isDefault: z.boolean().optional(),
    customPath: customPathSchema.nullable().optional()
  })
  .strict()
export const answerSchema = z.object({ id: z.string().uuid(), allow: z.boolean() }).strict()
