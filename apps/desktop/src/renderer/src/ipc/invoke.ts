/** 调用主进程 IPC 通道的类型化封装；只有 *-api.ts 与 stores 可以导入（.dependency-cruiser.cjs 检查）。 */
import { isProxy, toRaw } from 'vue'
import { fail, type Result } from '@workbench/shared'
import type { IpcChannel, IpcRequest, IpcResponse } from '../../../shared/ipc/contract'

/**
 * 响应式代理不能经结构化克隆传给主进程（会直接抛错），发送前按需还原成普通对象；
 * 未包含代理的普通对象与数组原样返回，Uint8Array 等内置类型直接透传。
 */
function plain(value: unknown): unknown {
  const wasProxy = isProxy(value)
  const raw: unknown = wasProxy ? toRaw(value) : value
  if (Array.isArray(raw)) {
    let changed = wasProxy
    const next = new Array<unknown>(raw.length)
    for (let i = 0; i < raw.length; i += 1) {
      const item = plain(raw[i])
      if (item !== raw[i]) changed = true
      next[i] = item
    }
    return changed ? next : raw
  }
  if (raw !== null && typeof raw === 'object' && Object.getPrototypeOf(raw) === Object.prototype) {
    let changed = wasProxy
    const source = raw as Record<string, unknown>
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(source)) {
      const next = plain(v)
      if (next !== v) changed = true
      out[k] = next
    }
    return changed ? out : raw
  }
  return raw
}

export async function invoke<C extends IpcChannel>(
  channel: C,
  request: IpcRequest<C>
): Promise<Result<IpcResponse<C>>> {
  try {
    return await window.workbench.invoke(channel, plain(request) as IpcRequest<C>)
  } catch {
    return fail('internal', `IPC 调用失败：${channel}`)
  }
}
