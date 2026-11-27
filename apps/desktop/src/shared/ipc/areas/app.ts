/** app 模块的 IPC 契约：应用信息、第三方许可与经系统浏览器打开外链。 */
import type { AppInfo, LicenseReport } from '../../dto/app'

export interface AppContract {
  'app:get-info': { request: null; response: AppInfo }
  'app:get-licenses': { request: null; response: LicenseReport }
  'app:open-external': { request: { url: string }; response: null }
}

export const APP_CHANNELS = [
  'app:get-info',
  'app:get-licenses',
  'app:open-external'
] as const satisfies readonly (keyof AppContract)[]
