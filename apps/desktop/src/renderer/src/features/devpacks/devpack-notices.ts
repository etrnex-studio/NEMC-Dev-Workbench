/** 开发包页顶部的更新提示：由扫描结果算出，按需要处理的程度排列（docs/architecture/devpacks.md §6）。 */
import type { DevPacksOverview, DevPackVersion } from '../../../../shared/dto/devpacks'

export type DevPackNotice =
  /** 官方发布了本机没有的版本，需要在 MC Studio 中下载。 */
  | { readonly kind: 'official'; readonly version: string }
  /** MC Studio 开始了这个版本的更新但还没有完成。 */
  | { readonly kind: 'updating'; readonly version: string }
  /** MC Studio 正在下载这个版本。 */
  | { readonly kind: 'downloading'; readonly version: string }
  /** 已下载比手动设定的默认版本更新的完整版本。 */
  | { readonly kind: 'newer'; readonly version: string; readonly target: DevPackVersion }

export function devpackNotices(overview: DevPacksOverview): DevPackNotice[] {
  const { versions, officialLatest, downloading, hint, defaultVersion } = overview
  const notices: DevPackNotice[] = []
  const installed = (version: string) => versions.some((v) => v.version === version)
  if (officialLatest && !installed(officialLatest) && !downloading.includes(officialLatest)) {
    notices.push({ kind: 'official', version: officialLatest })
  }
  for (const v of versions) if (v.updating) notices.push({ kind: 'updating', version: v.version })
  for (const version of downloading) notices.push({ kind: 'downloading', version })
  const newest = versions.find((v) => v.status === 'ok')
  if (hint === 'update' && newest && defaultVersion?.explicit) {
    notices.push({ kind: 'newer', version: newest.version, target: newest })
  }
  return notices
}
