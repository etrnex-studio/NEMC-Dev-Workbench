import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'
import type { Result } from '@workbench/shared'
import type { McpApprovalView } from '../../../shared/dto/mcp'
import { subscribe } from '../ipc/client'
import { invoke } from '../ipc/invoke'

/** Agent 发起、等待用户确认的工具调用：主进程推送最新的队列，主窗口逐个弹窗确认。 */
export const useMcpApprovalsStore = defineStore('mcp-approvals', () => {
  const pending = shallowRef<readonly McpApprovalView[]>([])
  const current = computed(() => pending.value[0] ?? null)
  let started = false

  async function start(): Promise<void> {
    if (started) return
    started = true
    subscribe('mcp:approvals-changed', (next) => (pending.value = next))
    const result = await invoke('mcp:approvals', null)
    if (result.kind === 'ok') pending.value = result.value
  }

  /** 先从队列里拿掉，弹窗立即切到下一个；主进程随后推送确认过的队列。 */
  function answer(id: string, allow: boolean): Promise<Result<null>> {
    pending.value = pending.value.filter((p) => p.id !== id)
    return invoke('mcp:approval-answer', { id, allow })
  }

  return { pending, current, start, answer }
})
