/** 需要确认的工具调用：排队交给界面，用户允许、拒绝或超时后放行或回绝；停止服务时全部回绝。 */
import { randomUUID } from 'node:crypto'
import type { McpApprovalView, McpRisk } from '../../../shared/dto/mcp'

interface ApprovalInput {
  readonly tool: string
  readonly risk: McpRisk
  readonly client: string | null
  readonly account: string | null
  readonly args: McpApprovalView['args']
}

export type ApprovalAnswer = 'allow' | 'deny' | 'timeout' | 'busy'

export interface Approvals {
  ask(input: ApprovalInput): Promise<ApprovalAnswer>
  /** 返回是否找到了这次调用（可能已经超时）。 */
  answer(id: string, allow: boolean): boolean
  pending(): readonly McpApprovalView[]
  /** 停用工具时立即拒绝该工具所有等待中的确认请求。 */
  cancelForTool(tool: string): void
  clear(): void
}

interface ApprovalOptions {
  /** 等待中的调用变化时通知界面。 */
  readonly changed: (views: readonly McpApprovalView[]) => void
  /** 有新的调用等待确认时把主窗口带到前台。 */
  readonly focus: () => void
  readonly timeoutMs: number
  /** 同时等待的上限；超出的调用直接回绝，避免弹窗堆积。 */
  readonly limit: number
}

interface Waiting {
  readonly view: McpApprovalView
  readonly resolve: (answer: ApprovalAnswer) => void
  readonly timer: ReturnType<typeof setTimeout>
}

export function createApprovals(options: ApprovalOptions): Approvals {
  const waiting = new Map<string, Waiting>()
  const pending = () => [...waiting.values()].map((w) => w.view)
  const settle = (id: string, answer: ApprovalAnswer): boolean => {
    const entry = waiting.get(id)
    if (!entry) return false
    clearTimeout(entry.timer)
    waiting.delete(id)
    entry.resolve(answer)
    options.changed(pending())
    return true
  }
  return {
    ask(input) {
      if (waiting.size >= options.limit) return Promise.resolve('busy')
      const id = randomUUID()
      const createdAt = Date.now()
      const view = { ...input, id, createdAt, expiresAt: createdAt + options.timeoutMs }
      return new Promise((resolve) => {
        const wasEmpty = waiting.size === 0
        const timer = setTimeout(() => settle(id, 'timeout'), options.timeoutMs)
        waiting.set(id, { view, resolve, timer })
        options.changed(pending())
        if (wasEmpty) options.focus()
      })
    },
    answer: (id, allow) => settle(id, allow ? 'allow' : 'deny'),
    pending,
    cancelForTool(tool) {
      for (const [id, entry] of [...waiting.entries()]) {
        if (entry.view.tool === tool) settle(id, 'deny')
      }
    },
    clear() {
      for (const id of [...waiting.keys()]) settle(id, 'deny')
    }
  }
}

const MAX_VALUE = 4000

const clampValue = (text: string): string =>
  text.length > MAX_VALUE ? `${text.slice(0, MAX_VALUE)}…` : text

/** 截断自定义审批摘要中的过长字段，避免弹窗渲染超长文本。 */
export function truncateApprovalArgs(args: McpApprovalView['args']): McpApprovalView['args'] {
  return args.map(({ key, value }) => ({ key, value: clampValue(value) }))
}

/** 调用参数转成给人看的文本：字符串原样，其他转 JSON；过长截断。 */
export function argsOf(args: Readonly<Record<string, unknown>>): McpApprovalView['args'] {
  return Object.entries(args)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => ({
      key,
      value: clampValue(typeof value === 'string' ? value : JSON.stringify(value))
    }))
}
