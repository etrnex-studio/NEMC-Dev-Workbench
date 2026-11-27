/** settings 模块：应用设置的默认值、合并更新与持久化。 */
import { settingsRoutes } from './settings.ipc'
import { createSettingsService, type SettingsDeps } from './settings.service'

export { appSettingsSchema } from './settings.schema'
export { defaultSettings, type SettingsService } from './settings.service'

export function createSettingsModule(deps: SettingsDeps) {
  const service = createSettingsService(deps)
  return { service, routes: settingsRoutes(service) }
}
