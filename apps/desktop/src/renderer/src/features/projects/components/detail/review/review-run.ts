/** 运行卡片的纯规则：能否审查、打包内容的摘要、Python 环境缺什么。 */
import { isWorldType } from '@workbench/shared'
import type { ProjectDetail } from '../../../../../../../shared/dto/projects'
import type { PythonEnvStatus } from '../../../../../../../shared/dto/python-env'

export type ReviewBlocker = 'broken' | 'noType' | 'noWorld' | 'noPacks'

type ProjectShape = Pick<ProjectDetail, 'health' | 'type' | 'packs' | 'world'>

/** 不能审查的原因：目录不可用、类型未知、世界类项目还没有世界、包类项目没有包。 */
export function reviewBlocker(p: ProjectShape): ReviewBlocker | null {
  if (p.health !== 'ok') return 'broken'
  if (!p.type) return 'noType'
  if (isWorldType(p.type)) return p.world?.path ? null : 'noWorld'
  return p.packs.length ? null : 'noPacks'
}

export interface PackageSummary {
  /** 世界类项目的世界名称（没有名称时为空字符串）；包类项目为 null。 */
  readonly world: string | null
  readonly behavior: number
  readonly resource: number
}

/** 推送时会打进包里的内容：世界类项目为世界与其中的包，包类项目为各个包。 */
export function packageSummary(p: ProjectShape): PackageSummary {
  const count = (kind: 'behavior' | 'resource'): number =>
    p.packs.filter((pack) => pack.kind === kind).length
  const world = isWorldType(p.type) && p.world?.path ? (p.world.levelName ?? '') : null
  return { world, behavior: count('behavior'), resource: count('resource') }
}

/** 审查前的 Python 环境：可用时列出版本，否则说明缺什么（脚本检查会跳过哪些由界面说明）。 */
export type PythonReadiness =
  | { readonly kind: 'ready'; readonly versions: string }
  | { readonly kind: 'noPython' }
  | { readonly kind: 'noModules'; readonly names: readonly string[] }

export function pythonReadiness(status: PythonEnvStatus): PythonReadiness {
  if (status.state === 'missing' || status.state === 'invalid') return { kind: 'noPython' }
  const usable = (state: string): boolean => state === 'installed' || state === 'outdated'
  const missing = status.modules.filter((m) => !usable(m.state)).map((m) => m.name)
  if (missing.length) return { kind: 'noModules', names: missing }
  const versions = [
    status.pythonVersion ? `Python ${status.pythonVersion}` : 'Python',
    ...status.modules.map((m) => (m.version ? `${m.name} ${m.version}` : m.name))
  ]
  return { kind: 'ready', versions: versions.join(' · ') }
}
