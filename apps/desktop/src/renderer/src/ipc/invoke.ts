/** 调用主进程 IPC 通道的类型化封装；只有 *-api.ts 与 stores 可以导入（.dependency-cruiser.cjs 检查）。 */
import { isProxy, toRaw } from 'vue'
import { fail, type Result } from '@workbench/shared'
import type { IpcChannel, IpcRequest, IpcResponse } from '../../../shared/ipc/contract'

/**
 * 响应式代理不能经结构化克隆传给主进程（会直接抛错），发送前逐层还原成普通对象；
 * Uint8Array 等内置类型原样保留。
 */
function plain(value: unknown): unknown {
  const raw: unknown = isProxy(value) ? toRaw(value) : value
  if (Array.isArray(raw)) return raw.map(plain)
  if (raw !== null && typeof raw === 'object' && Object.getPrototypeOf(raw) === Object.prototype) {
    return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, plain(v)]))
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
