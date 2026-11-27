/** settings 模块的 IPC 契约：读取与修改界面可改的设置（语言、主题、自动检查更新）；保存后广播给各窗口。 */
import type { AppSettings, AppSettingsPatch } from '../../dto/settings'

export interface SettingsContract {
  'settings:get': { request: null; response: AppSettings }
  'settings:update': { request: AppSettingsPatch; response: AppSettings }
}

export const SETTINGS_CHANNELS = [
  'settings:get',
  'settings:update'
] as const satisfies readonly (keyof SettingsContract)[]

export interface SettingsEvents {
  /** 设置已保存：各窗口（含日志窗口）据此同步语言与主题。 */
  'settings:changed': AppSettings
}

export const SETTINGS_EVENT_CHANNELS = [
  'settings:changed'
] as const satisfies readonly (keyof SettingsEvents)[]
