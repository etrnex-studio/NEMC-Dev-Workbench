/** preload：通过 contextBridge 暴露 window.workbench，只放行白名单中的通道与事件。 */
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { fail } from '@workbench/shared'
import { isIpcChannel, isIpcEventChannel } from '../shared/ipc/channels'
import type { WorkbenchBridge } from '../shared/ipc/contract'

const bridge: WorkbenchBridge = {
  invoke: async (channel, request) => {
    if (!isIpcChannel(channel)) return fail('invalid', `未登记的 IPC 通道：${String(channel)}`)
    return ipcRenderer.invoke(channel, request)
  },
  on: (channel, listener) => {
    if (!isIpcEventChannel(channel)) return () => undefined
    // 载荷由主进程按契约表发送，这里只做透传
    const handler = (_event: IpcRendererEvent, payload: unknown): void =>
      listener(payload as Parameters<typeof listener>[0])
    ipcRenderer.on(channel, handler)
    return () => void ipcRenderer.removeListener(channel, handler)
  }
}

contextBridge.exposeInMainWorld('workbench', bridge)
