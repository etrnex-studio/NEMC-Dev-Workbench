import { fail, ok, type Result } from '@workbench/shared'
import type { AppInfo, LicenseReport, QuitAction } from '../../../shared/dto/app'

export interface AppServiceDeps {
  readInfo: () => AppInfo
  loadLicenses: () => Promise<LicenseReport>
  /** 用系统浏览器打开外链；不符合安全策略时返回 false 且不打开。 */
  openExternal: (url: string) => boolean
  /** 处理主窗口退出确认弹窗返回的选择。 */
  decideQuit?: (action: QuitAction) => Promise<void>
}

export interface AppService {
  getInfo(): AppInfo
  getLicenses(): Promise<LicenseReport>
  openExternal(url: string): Result<null>
  decideQuit(action: QuitAction): Promise<Result<null>>
}

export function createAppService(deps: AppServiceDeps): AppService {
  return {
    getInfo: () => deps.readInfo(),
    getLicenses: () => deps.loadLicenses(),
    openExternal(url) {
      return deps.openExternal(url) ? ok(null) : fail('invalid', '只允许用浏览器打开 https 链接')
    },
    async decideQuit(action) {
      await deps.decideQuit?.(action)
      return ok(null)
    }
  }
}
