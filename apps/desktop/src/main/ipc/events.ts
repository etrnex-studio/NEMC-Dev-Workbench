import type { WebContents } from 'electron'
import type { IpcEventChannel, IpcEventPayload } from '../../shared/ipc/contract'

export type Publish = <E extends IpcEventChannel>(channel: E, payload: IpcEventPayload<E>) => void

/** 事件只发给应用自身的页面，登录窗口等外部页面收不到；支持按频道筛选目标窗口。 */
export function createPublisher(
  targets: (channel: IpcEventChannel) => readonly WebContents[]
): Publish {
  return (channel, payload) => {
    for (const contents of targets(channel)) {
      if (!contents.isDestroyed()) contents.send(channel, payload)
    }
  }
}
