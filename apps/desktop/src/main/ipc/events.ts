import type { WebContents } from 'electron'
import type { IpcEventChannel, IpcEventPayload } from '../../shared/ipc/contract'

export type Publish = <E extends IpcEventChannel>(channel: E, payload: IpcEventPayload<E>) => void

/** 事件只发给应用自身的页面，登录窗口等外部页面收不到。 */
export function createPublisher(targets: () => readonly WebContents[]): Publish {
  return (channel, payload) => {
    for (const contents of targets()) if (!contents.isDestroyed()) contents.send(channel, payload)
  }
}
