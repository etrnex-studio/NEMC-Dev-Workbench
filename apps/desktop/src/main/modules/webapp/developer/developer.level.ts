import type { DeveloperClassStep, OwnLevel } from '@workbench/nemc-api'
import type { LevelScaleCell } from '../../../../shared/dto/developer'

const TOP_CLASS = 5
const STEPS_PER_CLASS = 4
// 网页端第 5 阶进度条的分界常量，含义不明，照网页端计算（account-center.md §5）
const TOP_CLASS_PIVOT = 11_101_010_000

interface Cell {
  readonly level: number
  readonly exp: number
}

/** 当前阶的各级，前面插入上一阶的第 4 级视为第 0 级；第 1 阶插入经验 0。 */
function cells(own: OwnLevel, steps: readonly DeveloperClassStep[]): Cell[] {
  const ofClass = (classNo: number) => steps.filter((s) => s.classNo === classNo)
  const previous = own.classNo > 1 ? ofClass(own.classNo - 1)[STEPS_PER_CLASS - 1] : undefined
  const current = ofClass(own.classNo)
  const used = own.classNo < TOP_CLASS ? current.slice(0, STEPS_PER_CLASS) : current
  return [
    { level: 0, exp: previous?.expCeiling ?? 0 },
    ...used.map((s) => ({ level: s.level, exp: s.expCeiling }))
  ]
}

/**
 * 经验刻度：第 1–4 阶 5 格，最后一格为“即将升阶”；第 5 阶不满 5 级时取前 5 格，
 * 否则取第 5–11 格，最后一格为“MAX”。经验未达到该格时箭头置灰。
 */
export function levelScale(own: OwnLevel, steps: readonly DeveloperClassStep[]): LevelScaleCell[] {
  const all = cells(own, steps)
  const upper = own.classNo === TOP_CLASS && own.level >= 5
  const picked = upper ? all.slice(4, 11) : all.slice(0, 5)
  const lastKind = own.classNo < TOP_CLASS ? 'upgrade' : upper ? 'max' : 'level'
  return picked.map((cell, i) => ({
    kind: i === picked.length - 1 ? lastKind : 'level',
    level: cell.level + 1,
    exp: cell.exp,
    reached: own.totalExp >= cell.exp
  }))
}

/** 进度百分比；第 5 阶以常量为界：不满 5 级时作为上限，否则作为下限。超过 100 视为已满。 */
export function levelProgress(own: OwnLevel): { percent: number; full: boolean } {
  const top = own.classNo === TOP_CLASS
  const floor = top && own.level >= 5 ? TOP_CLASS_PIVOT : own.expFloor
  const ceiling = top && own.level < 5 ? TOP_CLASS_PIVOT : own.expCeiling
  const span = ceiling - floor
  const raw = span > 0 ? ((own.totalExp - floor) / span) * 100 : 0
  return { percent: Math.min(100, Math.max(0, raw)), full: raw > 100 }
}

/** “<阶名>lv.<级>”，阶名取等级表中该阶的第一项，与账号信息的开发者等级一致。 */
export function levelTitle(own: OwnLevel, steps: readonly DeveloperClassStep[]): string {
  const className = steps.find((s) => s.classNo === own.classNo)?.className
  return className && own.level ? `${className}lv.${own.level}` : ''
}

export const isTopClass = (own: OwnLevel): boolean => own.classNo === TOP_CLASS
