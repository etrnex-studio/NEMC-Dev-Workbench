/** 订阅主进程事件的类型化封装；调用通道见同目录的 invoke.ts。 */
import type { IpcEventChannel, IpcEventPayload } from '../../../shared/ipc/contract'

/** 订阅主进程事件，返回取消订阅的函数。 */
export function subscribe<E extends IpcEventChannel>(
  channel: E,
  listener: (payload: IpcEventPayload<E>) => void
): () => void {
  return window.workbench.on(channel, listener)
}
