import { fail, ok, type Result } from '@workbench/shared'
import type { AppInfo, LicenseReport } from '../../../shared/dto/app'

export interface AppServiceDeps {
  readInfo: () => AppInfo
  loadLicenses: () => Promise<LicenseReport>
  /** 用系统浏览器打开外链；不符合安全策略时返回 false 且不打开。 */
  openExternal: (url: string) => boolean
}

export interface AppService {
  getInfo(): AppInfo
  getLicenses(): Promise<LicenseReport>
  openExternal(url: string): Result<null>
}

export function createAppService(deps: AppServiceDeps): AppService {
  return {
    getInfo: () => deps.readInfo(),
    getLicenses: () => deps.loadLicenses(),
    openExternal(url) {
      return deps.openExternal(url) ? ok(null) : fail('invalid', '只允许用浏览器打开 https 链接')
    }
  }
}
