/** 编辑器共用 Agent 对话跨进程 DTO：基于 ACP（@agentclientprotocol/sdk）的流式事件、配置项、权限策略、历史持久化与检查点回滚。 */
import type { AgentAcpMode } from './mcp'
import type { StudioEditorKind } from './studio-editor'

export type AgentChatDomain = StudioEditorKind | 'workspace'

/** 编辑器窗口对应的 Agent 会话 ID 约定，主进程与渲染进程共用。 */
export function editorChatId(windowId: string): string {
  return `editor_${windowId || 'main'}`
}

export type AgentChatConnectionState =
  'disconnected' | 'connecting' | 'ready' | 'streaming' | 'idle' | 'error'

/** Agent 鉴权策略：ask 每次确认；auto_safe 自动放行只读与工作台编辑；auto_all 自动放行全部。 */
export type AgentChatPermissionPolicy = 'ask' | 'auto_safe' | 'auto_all'

export interface AgentChatMcpStatus {
  readonly enabled: boolean
  readonly running: boolean
  readonly port: number
}

export interface AgentChatCliOption {
  readonly id: string
  readonly name: string
  readonly command: string
  readonly acpMode: AgentAcpMode
  readonly bridgePackage: string | null
  readonly resolvedPath: string | null
  readonly version: string | null
  readonly detected: boolean
  readonly installed: boolean
  readonly marked: boolean
  readonly isDefault: boolean
  /** 本机已检测到可执行程序或桥接工具，可直接启动 ACP 会话。 */
  readonly ready: boolean
  /** 已配置可用（已标记为编辑器 CLI，或本机已检测到可执行程序）。 */
  readonly available: boolean
}

export interface AgentChatSelectOption {
  readonly value: string
  readonly name: string
  readonly description?: string
}

export interface AgentChatConfigOption {
  readonly id: string
  readonly name: string
  readonly category?: string
  readonly currentValue: string
  readonly options: readonly AgentChatSelectOption[]
}

export interface AgentChatSlashCommand {
  readonly name: string
  readonly description: string
}

export interface AgentChatUsage {
  readonly used: number
  readonly size: number
}

export interface AgentChatImageAttachment {
  readonly label: string
  readonly mimeType: 'image/png'
  readonly base64: string
  readonly width: number
  readonly height: number
  readonly hitNodes?: readonly string[]
}

export interface AgentChatToolLocation {
  readonly path: string
  readonly line?: number
}

export interface AgentChatToolCallState {
  readonly id: string
  readonly title: string
  readonly kind: string
  readonly status: 'pending' | 'in_progress' | 'completed' | 'failed'
  readonly detail?: string
  readonly rawInput?: string
  readonly rawOutput?: string
  readonly locations?: readonly AgentChatToolLocation[]
  readonly autoApproved?: boolean
}

export interface AgentChatPlanItem {
  readonly content: string
  readonly priority: string
  readonly status: string
}

interface AgentChatPermissionOption {
  readonly optionId: string
  readonly name: string
  readonly kind: string
}

export interface AgentChatPermissionRequest {
  readonly requestId: string
  readonly chatId: string
  readonly title: string
  readonly kind: string
  readonly detail?: string
  readonly locations?: readonly AgentChatToolLocation[]
  readonly options: readonly AgentChatPermissionOption[]
}

export interface AgentChatSavedAttachment {
  readonly id: string
  readonly kind: 'node' | 'diagnostic' | 'file' | 'image'
  readonly label: string
  readonly detail?: string
  readonly path?: string
  readonly nodeType?: string
  readonly relativePath?: string
  readonly severity?: 'error' | 'warning' | 'info'
  readonly message?: string
  readonly width?: number
  readonly height?: number
  readonly hitNodes?: readonly string[]
}

interface AgentChatSavedDiffEntry {
  readonly path: string
  readonly kind: 'added' | 'removed' | 'modified'
  readonly changes: readonly {
    readonly key: string
    readonly before?: string
    readonly after?: string
  }[]
}

export interface AgentChatSavedMessage {
  readonly id: string
  readonly role: 'user' | 'assistant'
  readonly text: string
  readonly thought: string
  readonly tools: readonly AgentChatToolCallState[]
  readonly plan: readonly AgentChatPlanItem[]
  readonly attachments: readonly AgentChatSavedAttachment[]
  readonly diffs: readonly AgentChatSavedDiffEntry[]
  readonly stopReason: string | null
  readonly error: string | null
  readonly timestamp: number
}

export interface AgentChatConversationSummary {
  readonly id: string
  readonly projectId: string
  readonly domain: AgentChatDomain
  readonly title: string
  readonly agentId: string
  readonly acpSessionId: string | null
  readonly messageCount: number
  readonly createdAt: number
  readonly updatedAt: number
  /** 该历史会话是否正被其他打开的编辑器窗口占用。 */
  readonly activeInOtherWindow?: boolean
}

export interface AgentChatHistoryChangedEvent {
  readonly projectId: string
}

export interface AgentChatConversationRecord extends AgentChatConversationSummary {
  readonly permissionPolicy: AgentChatPermissionPolicy
  readonly configValues: Readonly<Record<string, string>>
  readonly messages: readonly AgentChatSavedMessage[]
}

export interface AgentChatConnectInput {
  readonly chatId: string
  readonly agentId: string
  readonly projectId: string
  readonly domain: AgentChatDomain
  readonly conversationId?: string | null
  readonly resumeSessionId?: string | null
  readonly permissionPolicy?: AgentChatPermissionPolicy
}

export interface AgentChatConnectResult {
  readonly agentId: string
  readonly agentName: string
  readonly acpSessionId: string
  readonly resumed: boolean
  readonly supportsImage: boolean
  readonly supportsLoadSession: boolean
  readonly configOptions: readonly AgentChatConfigOption[]
  readonly commands: readonly AgentChatSlashCommand[]
}

export interface AgentChatSendInput {
  readonly chatId: string
  readonly agentId: string
  readonly projectId: string
  readonly tabId?: string | null
  readonly domain: AgentChatDomain
  readonly conversationId?: string | null
  readonly prompt: string
  readonly contextSummary?: string
  /** 前序对话摘要：仅当主进程新建会话或未能从远端恢复历史时才注入，避免同活会话重复消耗上下文。 */
  readonly priorContext?: string
  readonly images?: readonly AgentChatImageAttachment[]
  readonly resumeSessionId?: string | null
  readonly permissionPolicy?: AgentChatPermissionPolicy
}

export interface AgentChatSendResult {
  readonly turnId: string
  readonly checkpointId: string | null
  readonly acpSessionId: string
}

export type AgentChatStreamEvent =
  | {
      readonly type: 'status'
      readonly chatId: string
      readonly agentId: string
      readonly state: AgentChatConnectionState
      readonly message?: string
    }
  | {
      readonly type: 'session_info'
      readonly chatId: string
      readonly acpSessionId: string
    }
  | {
      readonly type: 'config_options'
      readonly chatId: string
      readonly configOptions: readonly AgentChatConfigOption[]
    }
  | {
      readonly type: 'commands'
      readonly chatId: string
      readonly commands: readonly AgentChatSlashCommand[]
    }
  | {
      readonly type: 'usage'
      readonly chatId: string
      readonly usage: AgentChatUsage
    }
  | {
      readonly type: 'turn_start'
      readonly chatId: string
      readonly turnId: string
      readonly checkpointId: string | null
    }
  | {
      readonly type: 'text_delta'
      readonly chatId: string
      readonly turnId: string
      readonly text: string
    }
  | {
      readonly type: 'thought_delta'
      readonly chatId: string
      readonly turnId: string
      readonly text: string
    }
  | {
      readonly type: 'tool_call'
      readonly chatId: string
      readonly turnId: string
      readonly tool: AgentChatToolCallState
    }
  | {
      readonly type: 'plan'
      readonly chatId: string
      readonly turnId: string
      readonly entries: readonly AgentChatPlanItem[]
    }
  | {
      readonly type: 'permission_request'
      readonly chatId: string
      readonly request: AgentChatPermissionRequest
    }
  | {
      readonly type: 'permission_resolved'
      readonly chatId: string
      readonly requestId: string
    }
  | {
      readonly type: 'turn_done'
      readonly chatId: string
      readonly turnId: string
      readonly stopReason: string
    }
  | {
      readonly type: 'error'
      readonly chatId: string
      readonly turnId: string | null
      readonly message: string
    }
