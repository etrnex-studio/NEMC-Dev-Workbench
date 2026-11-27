/** 默认版本与侧栏提示的计算规则（docs/architecture/devpacks.md §4）。 */
import type { DevPackHint, DevPacksOverview } from '../../../shared/dto/devpacks'
import type { ScannedVersion } from './devpacks.scan'
import { isNewer } from './devpacks.version'

export interface SavedDefault {
  readonly version: string
  readonly path: string
}

interface DefaultInput {
  /** 新版本在前。 */
  readonly versions: readonly ScannedVersion[]
  readonly saved: SavedDefault | null
  readonly same: (a: string, b: string) => boolean
}

interface HintInput {
  readonly count: number
  readonly saved: boolean
  readonly chosen: ScannedVersion | null
  readonly newest: ScannedVersion | null
}

/** 设置中的默认版本仍在扫描结果中时使用它，否则自动选择最新的完整版本。 */
export function chooseDefault({
  versions,
  saved,
  same
}: DefaultInput): Pick<DevPacksOverview, 'defaultVersion' | 'hint'> {
  const newest = versions.find((v) => v.status === 'ok') ?? null
  const chosen = saved ? (versions.find((v) => same(v.path, saved.path)) ?? null) : null
  const current = chosen ?? newest
  return {
    defaultVersion: current
      ? { version: current.version, path: current.path, explicit: chosen !== null }
      : null,
    hint: hintFor({ count: versions.length, saved: saved !== null, chosen, newest })
  }
}

/** none 一个都没有；attention 默认版本不存在或不完整；update 有比默认版本更新的完整版本。 */
function hintFor({ count, saved, chosen, newest }: HintInput): DevPackHint | null {
  if (count === 0) return 'none'
  if (saved && chosen?.status !== 'ok') return 'attention'
  if (!chosen) return newest ? null : 'attention'
  return newest && isNewer(newest.version, chosen.version) ? 'update' : null
}
