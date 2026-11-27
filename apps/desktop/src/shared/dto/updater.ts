/** 应用内更新：只在 Windows 的安装版中可用，开发模式与其他系统为 unsupported 并说明原因。 */

/** dev 为开发模式（应用没有打包）；platform 为不是 Windows。 */
export type UpdateUnsupportedReason = 'dev' | 'platform'

/** 更新的当前状态；检查与下载的失败也是一种状态（error），code 为失败码。 */
export type UpdateStatus =
  | { readonly state: 'unsupported'; readonly reason: UpdateUnsupportedReason }
  | { readonly state: 'idle' }
  | { readonly state: 'checking' }
  | { readonly state: 'available'; readonly version: string; readonly notes?: string }
  | { readonly state: 'not-available' }
  | { readonly state: 'downloading'; readonly version: string; readonly percent: number }
  | { readonly state: 'downloaded'; readonly version: string }
  | { readonly state: 'error'; readonly code: string }
