/** 运行卡片的纯规则：能否审查、打包内容的摘要、Python 环境缺什么或是否未对齐校准版本。 */
import { isWorldType } from '@workbench/shared'
import type { ProjectDetail } from '../../../../../../../shared/dto/projects'
import {
  PYLINT_CALIBRATION,
  type PythonEnvStatus,
  type PythonModule
} from '../../../../../../../shared/dto/python-env'
import type { ReviewPythonInfo } from '../../../../../../../shared/dto/review'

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

/** 审查前的 Python 环境：完全对齐、可用但未对齐校准版本，或缺少 Python / 模块。 */
export type PythonReadiness =
  | { readonly kind: 'ready'; readonly versions: string }
  | {
      readonly kind: 'outdated'
      readonly versions: string
      readonly target: string
    }
  | { readonly kind: 'noPython' }
  | { readonly kind: 'noModules'; readonly names: readonly string[] }

function formatModuleCurrent(m: PythonModule): string {
  if (!m.version) return m.name
  const base = `${m.name} ${m.version}`
  return m.astroidVersion ? `${base} / astroid ${m.astroidVersion}` : base
}

function formatModuleTarget(m: PythonModule): string {
  if (!m.target) return m.name
  return m.targetAstroid ? `${m.target} / ${m.targetAstroid}` : m.target
}

export function pythonReadiness(status: PythonEnvStatus): PythonReadiness {
  if (status.state === 'missing' || status.state === 'invalid') return { kind: 'noPython' }
  const usable = (state: string): boolean => state === 'installed' || state === 'outdated'
  const missing = status.modules.filter((m) => !usable(m.state)).map((m) => m.name)
  if (missing.length) return { kind: 'noModules', names: missing }
  const versions = [
    status.pythonVersion ? `Python ${status.pythonVersion}` : 'Python',
    ...status.modules.map(formatModuleCurrent)
  ].join(' · ')
  const outdated = status.modules.filter((m) => m.state === 'outdated')
  if (outdated.length) {
    return {
      kind: 'outdated',
      versions,
      target: outdated.map(formatModuleTarget).join(', ')
    }
  }
  return { kind: 'ready', versions }
}

/** 审查结果中的版本未对齐目标文本；未标记 versionMismatch 时返回 null。 */
export function formatPythonMismatch(python: ReviewPythonInfo): string | null {
  if (!python.versionMismatch) return null
  const expectedPylint = python.expectedPylintVersion ?? PYLINT_CALIBRATION.pylint
  const expectedAstroid = python.expectedAstroidVersion ?? PYLINT_CALIBRATION.astroid
  return `pylint ${expectedPylint} / astroid ${expectedAstroid}`
}
