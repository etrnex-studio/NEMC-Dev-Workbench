/** app 模块的 IPC 契约：应用信息、第三方许可、打开外链与退出确认。 */
import type { AppInfo, LicenseReport, QuitAction, QuitConfirmPrompt } from '../../dto/app'

export interface AppContract {
  'app:get-info': { request: null; response: AppInfo }
  'app:get-licenses': { request: null; response: LicenseReport }
  'app:open-external': { request: { url: string }; response: null }
  'app:quit-decide': { request: { action: QuitAction }; response: null }
}

export interface AppEvents {
  /** 主窗口或应用准备退出但仍有开发测试运行时，由主进程推送给主窗口弹出确认框。 */
  'app:quit-confirm': QuitConfirmPrompt
}

export const APP_CHANNELS = [
  'app:get-info',
  'app:get-licenses',
  'app:open-external',
  'app:quit-decide'
] as const satisfies readonly (keyof AppContract)[]

export const APP_EVENT_CHANNELS = [
  'app:quit-confirm'
] as const satisfies readonly (keyof AppEvents)[]
