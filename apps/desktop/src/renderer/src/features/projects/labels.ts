/** 项目类型、健康状态与包类型到文本键和标签外观的映射，只在这里维护。 */
import { PROJECT_KINDS, typeOfCategory, typesOfFamily } from '@workbench/shared'
import type { ProjectHealth, ProjectPackView, ProjectType } from '../../../../shared/dto/projects'

type TagTone = 'default' | 'info' | 'success' | 'warning' | 'error'

/**
 * 目录不可用时可以执行的修复；移除总是可用，不在此列。
 * adopt：目录被换成了别的项目时，按目录中的项目更新登记（主进程的 repair 处理，不改写目录内容）。
 */
export type HealthFix = 'relocate' | 'repair' | 'adopt'

export const typeKey = (type: ProjectType | null): string => `projects.types.${type ?? 'unknown'}`

/** 平台资源类别的文本：对应某个项目类型时用类型名称，其他为“其他类别”。 */
export function categoryKey(category: number): string {
  const type = typeOfCategory(category)
  return type ? typeKey(type) : 'projects.platform.otherCategory'
}

/** 导入或改类型时可选的同类类型（地图 / 联机大厅，或附加包 / 材质包）。 */
export const typeFamily = (type: ProjectType): readonly ProjectType[] =>
  typesOfFamily(PROJECT_KINDS[type].family)

/** 从平台组件导入时按组件的资源类别预选类型，只在识别结果的同一类内生效。 */
export function typeForCategory(category: number | null, detected: ProjectType | null) {
  const mapped = category === null ? null : typeOfCategory(category)
  if (!mapped || !detected) return detected
  return typeFamily(detected).includes(mapped) ? mapped : detected
}

export const HEALTH_TONES: Readonly<Record<ProjectHealth, TagTone>> = {
  ok: 'success',
  missing_dir: 'error',
  missing_marker: 'warning',
  mismatch: 'warning'
}

const HEALTH_FIXES: Readonly<Record<ProjectHealth, readonly HealthFix[]>> = {
  ok: [],
  missing_dir: ['relocate'],
  missing_marker: ['repair'],
  mismatch: ['adopt', 'relocate']
}

export const fixesOf = (health: ProjectHealth): readonly HealthFix[] => HEALTH_FIXES[health]

export const PACK_TONES: Readonly<Record<ProjectPackView['kind'], TagTone>> = {
  behavior: 'success',
  resource: 'info'
}
