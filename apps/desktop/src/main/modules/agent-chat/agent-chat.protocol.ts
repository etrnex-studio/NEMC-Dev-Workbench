/** ACP 协议纯函数：归一化配置项/模型/模式、解析富内容与文件定位、评估鉴权策略与流式脱敏。 */
import type { RequestPermissionRequest, SessionUpdate } from '@agentclientprotocol/sdk'
import { redactText } from '@workbench/shared'
import type {
  AgentChatCliOption,
  AgentChatConfigOption,
  AgentChatPermissionPolicy,
  AgentChatSelectOption,
  AgentChatSlashCommand,
  AgentChatStreamEvent,
  AgentChatToolCallState,
  AgentChatToolLocation
} from '../../../shared/dto/agent-chat'
import type { McpAgentView } from '../../../shared/dto/mcp'

const MAX_TOOL_TEXT = 3200
const SAFE_TOOL_KINDS = new Set(['read', 'search', 'think'])
const RISKY_TOOL_KINDS = new Set(['execute', 'delete'])
const UI_JSON_PATH_RE = /(?:^|[\s"'/\\])ui[/\\][^\s"']*\.jsonc?/i

export type TextRedactor = (text: string) => string

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function asString(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

function serializeRawInput(raw: unknown): string {
  if (raw === undefined || raw === null) return ''
  if (typeof raw === 'string') return raw
  try {
    return JSON.stringify(raw)
  } catch {
    // 无法序列化的入参按空串处理
    return ''
  }
}

/** 检测工具调用是否直接触碰磁盘上的 ui/*.json 文件（排除精确工作台 MCP 工具前缀）。 */
export function touchesUiJsonOnDisk(params: RequestPermissionRequest): boolean {
  const title = String(params.toolCall.title ?? '')
    .trim()
    .toLowerCase()
  if (title.startsWith('mcp_nemc-workbench_')) return false
  if (UI_JSON_PATH_RE.test(title)) return true
  const locs = extractToolLocations(params.toolCall.locations)
  if (locs.some((loc) => UI_JSON_PATH_RE.test(loc.path))) return true
  return UI_JSON_PATH_RE.test(serializeRawInput(params.toolCall.rawInput))
}

function flattenSelectOptions(raw: unknown): AgentChatSelectOption[] {
  if (!Array.isArray(raw)) return []
  const out: AgentChatSelectOption[] = []
  for (const item of raw) {
    if (!isRecord(item)) continue
    if (Array.isArray(item['options'])) {
      out.push(...flattenSelectOptions(item['options']))
      continue
    }
    const value = asString(item['value'])
    const name = asString(item['name']) || value
    if (!value) continue
    const desc = asString(item['description'])
    out.push({ value, name, ...(desc ? { description: desc } : {}) })
  }
  return out
}

function parseRawConfigOptions(raw: unknown): AgentChatConfigOption[] {
  if (!Array.isArray(raw)) return []
  const out: AgentChatConfigOption[] = []
  for (const item of raw) {
    if (!isRecord(item)) continue
    if (item['type'] !== undefined && item['type'] !== 'select') continue
    const id = asString(item['id'])
    const currentValue = asString(item['currentValue'])
    const options = flattenSelectOptions(item['options'])
    const firstOpt = options[0]
    if (!id || !firstOpt) continue
    const name = asString(item['name']) || id
    const category = asString(item['category']) || undefined
    out.push({
      id,
      name,
      ...(category ? { category } : {}),
      currentValue: currentValue || firstOpt.value,
      options
    })
  }
  return out
}

function parseNamedOptionList(raw: unknown, valueKey: string): AgentChatSelectOption[] {
  if (!Array.isArray(raw)) return []
  const out: AgentChatSelectOption[] = []
  for (const item of raw) {
    if (!isRecord(item)) continue
    const value = asString(item[valueKey])
    if (!value) continue
    const name = asString(item['name']) || value
    const desc = asString(item['description'])
    out.push({ value, name, ...(desc ? { description: desc } : {}) })
  }
  return out
}

function fallbackLegacyOptions(raw: Record<string, unknown>): AgentChatConfigOption[] {
  const out: AgentChatConfigOption[] = []
  const models = raw['models']
  if (isRecord(models)) {
    const options = parseNamedOptionList(models['availableModels'], 'modelId')
    const first = options[0]
    if (first) {
      out.push({
        id: 'model',
        name: 'Model',
        category: 'model',
        currentValue: asString(models['currentModelId']) || first.value,
        options
      })
    }
  }
  const modes = raw['modes']
  if (isRecord(modes)) {
    const options = parseNamedOptionList(modes['availableModes'], 'id')
    const first = options[0]
    if (first) {
      out.push({
        id: 'mode',
        name: 'Mode',
        category: 'mode',
        currentValue: asString(modes['currentModeId']) || first.value,
        options
      })
    }
  }
  return out
}

/** 归一化 session/new、session/load 或 config_option_update 返回的配置选项列表。 */
export function normalizeConfigOptions(raw: unknown): readonly AgentChatConfigOption[] {
  if (Array.isArray(raw)) return parseRawConfigOptions(raw)
  if (!isRecord(raw)) return []
  const explicit = parseRawConfigOptions(raw['configOptions'])
  if (explicit.length > 0) return explicit
  return fallbackLegacyOptions(raw)
}

export function applyModeUpdate(
  options: readonly AgentChatConfigOption[],
  modeId: string
): readonly AgentChatConfigOption[] {
  if (!modeId) return options
  return options.map((opt) =>
    opt.id === 'mode' || opt.category === 'mode' ? { ...opt, currentValue: modeId } : opt
  )
}

export function extractContentText(content: unknown): string {
  if (!isRecord(content)) return ''
  const type = asString(content['type'])
  if (type === 'text') return asString(content['text'])
  if (type === 'resource_link') {
    const uri = asString(content['uri'])
    const name = asString(content['name']) || asString(content['title']) || uri
    return uri ? `[${name}](${uri})` : name
  }
  if (type === 'resource' && isRecord(content['resource'])) {
    const res = content['resource']
    const text = asString(res['text'])
    const uri = asString(res['uri'])
    if (text) return text
    return uri ? `[${uri}](${uri})` : ''
  }
  return ''
}

export function extractToolLocations(raw: unknown): readonly AgentChatToolLocation[] {
  if (!Array.isArray(raw)) return []
  const out: AgentChatToolLocation[] = []
  for (const item of raw) {
    if (!isRecord(item)) continue
    const path = asString(item['path']).trim()
    if (!path) continue
    const line =
      typeof item['line'] === 'number' && Number.isFinite(item['line'])
        ? Math.max(1, Math.floor(item['line']))
        : undefined
    out.push({ path, ...(line !== undefined ? { line } : {}) })
  }
  return out
}

export function truncateText(
  raw: unknown,
  max = MAX_TOOL_TEXT,
  redact: TextRedactor = redactText
): string | undefined {
  if (raw === undefined || raw === null) return undefined
  const rawStr = typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2)
  if (!rawStr) return undefined
  const str = redact(rawStr)
  return str.length > max ? `${str.slice(0, max - 1)}…` : str
}

function extractToolContentOutput(rawContent: unknown, redact: TextRedactor): string | undefined {
  if (!Array.isArray(rawContent) || rawContent.length === 0) return undefined
  const parts: string[] = []
  for (const block of rawContent) {
    if (!isRecord(block)) continue
    const type = asString(block['type'])
    if (type === 'content' && block['content']) {
      const text = extractContentText(block['content'])
      if (text) parts.push(text)
    } else if (type === 'diff') {
      const path = asString(block['path'])
      const after = asString(block['newText'])
      parts.push(path ? `diff: ${path}\n${after}` : after)
    }
  }
  return parts.length > 0 ? truncateText(parts.join('\n\n'), MAX_TOOL_TEXT, redact) : undefined
}

function isAutoSafeTool(params: RequestPermissionRequest): boolean {
  const kind = String(params.toolCall.kind ?? 'other').toLowerCase()
  if (RISKY_TOOL_KINDS.has(kind)) return false
  if (!SAFE_TOOL_KINDS.has(kind)) return false
  return true
}

/** 按鉴权策略判断是否自动放行当前 ACP 权限请求：仅允许单次 allow_once，绝不降级到 allow_always。 */
export function evaluatePermissionPolicy(
  policy: AgentChatPermissionPolicy,
  params: RequestPermissionRequest
): { readonly auto: boolean; readonly optionId?: string } {
  if (policy === 'ask') return { auto: false }
  const allowOnce = params.options.find((o) => String(o.kind) === 'allow_once')
  if (!allowOnce) return { auto: false }
  if (policy === 'auto_all' || isAutoSafeTool(params)) {
    return { auto: true, optionId: allowOnce.optionId }
  }
  return { auto: false }
}

function normalizeToolStatus(status: unknown): AgentChatToolCallState['status'] {
  if (status === 'in_progress' || status === 'completed' || status === 'failed') return status
  return 'pending'
}

function buildToolState(
  update: Extract<SessionUpdate, { sessionUpdate: 'tool_call' | 'tool_call_update' }>,
  redact: TextRedactor
): AgentChatToolCallState {
  const locations = extractToolLocations(update.locations)
  const rawInput = truncateText(update.rawInput, MAX_TOOL_TEXT, redact)
  const rawOutput =
    truncateText(update.rawOutput, MAX_TOOL_TEXT, redact) ??
    extractToolContentOutput(update.content, redact)
  const detail = truncateText(update.rawOutput ?? update.rawInput, 200, redact)
  return {
    id: update.toolCallId,
    title: redact(update.title ?? update.toolCallId),
    kind: update.kind ?? 'other',
    status: normalizeToolStatus(update.status),
    ...(detail ? { detail } : {}),
    ...(rawInput ? { rawInput } : {}),
    ...(rawOutput ? { rawOutput } : {}),
    ...(locations.length > 0 ? { locations } : {})
  }
}

export interface SessionUpdateBridge {
  readonly chatId: string
  readonly getTurnId: () => string | null
  readonly isReplaying: () => boolean
  readonly setCommands: (cmds: readonly AgentChatSlashCommand[]) => void
  readonly getConfigOptions: () => readonly AgentChatConfigOption[]
  readonly setConfigOptions: (opts: readonly AgentChatConfigOption[]) => void
  readonly redact?: TextRedactor
  readonly emit: (event: AgentChatStreamEvent) => void
}

function readUsageFields(update: unknown): { readonly used: number; readonly size: number } | null {
  if (!isRecord(update)) return null
  const used = update['used']
  const size = update['size']
  if (typeof used === 'number' && typeof size === 'number' && size > 0) {
    return { used, size }
  }
  return null
}

function dispatchGlobalUpdate(update: SessionUpdate, b: SessionUpdateBridge): boolean {
  if (update.sessionUpdate === 'available_commands_update') {
    const cmds = (update.availableCommands ?? []).map((c) => ({
      name: c.name,
      description: c.description ?? ''
    }))
    b.setCommands(cmds)
    b.emit({ type: 'commands', chatId: b.chatId, commands: cmds })
    return true
  }
  if (update.sessionUpdate === 'config_option_update') {
    const opts = normalizeConfigOptions(update.configOptions)
    b.setConfigOptions(opts)
    b.emit({ type: 'config_options', chatId: b.chatId, configOptions: opts })
    return true
  }
  if (update.sessionUpdate === 'current_mode_update') {
    const opts = applyModeUpdate(b.getConfigOptions(), update.currentModeId)
    b.setConfigOptions(opts)
    b.emit({ type: 'config_options', chatId: b.chatId, configOptions: opts })
    return true
  }
  if (update.sessionUpdate === 'usage_update') {
    const usage = readUsageFields(update)
    if (usage) b.emit({ type: 'usage', chatId: b.chatId, usage })
    return true
  }
  return false
}

function dispatchTurnUpdate(update: SessionUpdate, turnId: string, b: SessionUpdateBridge): void {
  const redact = b.redact ?? redactText
  if (update.sessionUpdate === 'agent_message_chunk') {
    const text = extractContentText(update.content)
    if (text) b.emit({ type: 'text_delta', chatId: b.chatId, turnId, text: redact(text) })
  } else if (update.sessionUpdate === 'agent_thought_chunk') {
    const text = extractContentText(update.content)
    if (text) b.emit({ type: 'thought_delta', chatId: b.chatId, turnId, text: redact(text) })
  } else if (update.sessionUpdate === 'tool_call' || update.sessionUpdate === 'tool_call_update') {
    b.emit({ type: 'tool_call', chatId: b.chatId, turnId, tool: buildToolState(update, redact) })
  } else if (update.sessionUpdate === 'plan') {
    const entries = (update.entries ?? []).map((e) => ({
      content: redact(e.content),
      priority: String(e.priority ?? 'medium'),
      status: String(e.status ?? 'pending')
    }))
    b.emit({ type: 'plan', chatId: b.chatId, turnId, entries })
  }
}

export function dispatchSessionUpdate(update: SessionUpdate, b: SessionUpdateBridge): void {
  if (dispatchGlobalUpdate(update, b) || b.isReplaying()) return
  const turnId = b.getTurnId()
  if (turnId) dispatchTurnUpdate(update, turnId, b)
}

export function toCliOptions(agents: readonly McpAgentView[]): readonly AgentChatCliOption[] {
  const out: AgentChatCliOption[] = []
  for (const a of agents) {
    const cli = a.cli
    if (!cli) continue
    const ready = Boolean(cli.resolvedPath || (cli.acpMode === 'bridge' && a.detected))
    const available = Boolean(cli.marked || cli.resolvedPath || (a.status === 'installed' && ready))
    out.push({
      id: a.id,
      name: a.name,
      command: cli.command,
      acpMode: cli.acpMode,
      bridgePackage: cli.bridgePackage,
      resolvedPath: cli.resolvedPath,
      version: cli.version,
      detected: a.detected,
      installed: a.status === 'installed',
      marked: cli.marked,
      isDefault: cli.isDefault,
      ready,
      available
    })
  }
  return out
}
