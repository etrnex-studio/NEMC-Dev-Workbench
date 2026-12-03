/** ACP 权限请求等待队列：管理交互审批的挂起、上限淘汰、选项校验、超时取消与策略自动放行。 */
import { randomUUID } from 'node:crypto'
import type { RequestPermissionRequest, RequestPermissionResponse } from '@agentclientprotocol/sdk'
import type {
  AgentChatPermissionPolicy,
  AgentChatPermissionRequest,
  AgentChatStreamEvent
} from '../../../shared/dto/agent-chat'
import {
  evaluatePermissionPolicy,
  extractToolLocations,
  truncateText,
  type TextRedactor
} from './agent-chat.protocol'

interface PendingPermission {
  readonly chatId: string
  readonly validOptionIds: ReadonlySet<string>
  readonly timer: ReturnType<typeof setTimeout>
  resolve(res: RequestPermissionResponse): void
}

const PERMISSION_TIMEOUT_MS = 120_000
const MAX_PENDING_PERMS = 10

function buildPermissionView(opts: {
  readonly requestId: string
  readonly chatId: string
  readonly params: RequestPermissionRequest
  readonly redact?: TextRedactor
}): AgentChatPermissionRequest {
  const { requestId, chatId, params, redact } = opts
  const locations = extractToolLocations(params.toolCall.locations)
  const detail = truncateText(params.toolCall.rawInput, 800, redact)
  const rawTitle = params.toolCall.title ?? params.toolCall.toolCallId
  return {
    requestId,
    chatId,
    title: redact ? redact(rawTitle) : rawTitle,
    kind: params.toolCall.kind ?? 'other',
    ...(detail ? { detail } : {}),
    ...(locations.length > 0 ? { locations } : {}),
    options: params.options.map((opt) => ({
      optionId: opt.optionId,
      name: opt.name,
      kind: String(opt.kind)
    }))
  }
}

function evictOverflowPermission(pending: Map<string, PendingPermission>): void {
  while (pending.size >= MAX_PENDING_PERMS) {
    const oldestKey = pending.keys().next().value
    if (oldestKey === undefined) break
    const oldest = pending.get(oldestKey)
    if (!oldest) break
    oldest.resolve({ outcome: { outcome: 'cancelled' } })
  }
}

function enqueuePermission(input: {
  readonly pending: Map<string, PendingPermission>
  readonly emit: (event: AgentChatStreamEvent) => void
  readonly chatId: string
  readonly params: RequestPermissionRequest
  readonly redact?: TextRedactor
}): Promise<RequestPermissionResponse> {
  const { pending, emit, chatId, params, redact } = input
  evictOverflowPermission(pending)
  const requestId = `acp_perm_${randomUUID()}`
  const validOptionIds = new Set(params.options.map((o) => o.optionId))
  return new Promise((resolve) => {
    const finish = (res: RequestPermissionResponse) => {
      const entry = pending.get(requestId)
      if (!entry) return
      clearTimeout(entry.timer)
      pending.delete(requestId)
      emit({ type: 'permission_resolved', chatId, requestId })
      resolve(res)
    }
    const timer = setTimeout(
      () => finish({ outcome: { outcome: 'cancelled' } }),
      PERMISSION_TIMEOUT_MS
    )
    pending.set(requestId, { chatId, validOptionIds, timer, resolve: finish })
    emit({
      type: 'permission_request',
      chatId,
      request: buildPermissionView({ requestId, chatId, params, redact })
    })
  })
}

export function createPermissionQueue(
  emit: (event: AgentChatStreamEvent) => void,
  redact?: TextRedactor
) {
  const pending = new Map<string, PendingPermission>()

  function handle(
    chatId: string,
    params: RequestPermissionRequest,
    policy: AgentChatPermissionPolicy
  ): Promise<RequestPermissionResponse> {
    const decision = evaluatePermissionPolicy(policy, params)
    if (decision.auto && decision.optionId) {
      return Promise.resolve({ outcome: { outcome: 'selected', optionId: decision.optionId } })
    }
    return enqueuePermission({ pending, emit, chatId, params, redact })
  }

  function answer(requestId: string, optionId: string | null, chatId?: string): boolean {
    const entry = pending.get(requestId)
    if (!entry) return false
    if (chatId && entry.chatId !== chatId) return false
    if (optionId !== null && !entry.validOptionIds.has(optionId)) return false
    entry.resolve(
      optionId
        ? { outcome: { outcome: 'selected', optionId } }
        : { outcome: { outcome: 'cancelled' } }
    )
    return true
  }

  function cancelByChat(chatId: string): void {
    for (const [id, item] of [...pending.entries()]) {
      if (item.chatId === chatId) answer(id, null)
    }
  }

  function hasPending(chatId: string): boolean {
    for (const item of pending.values()) {
      if (item.chatId === chatId) return true
    }
    return false
  }

  function clearAll(): void {
    for (const id of [...pending.keys()]) answer(id, null)
  }

  return { handle, answer, cancelByChat, hasPending, clearAll }
}
