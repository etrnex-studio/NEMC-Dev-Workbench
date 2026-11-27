/** 包与版本表单：从详情生成表单，比较出要提交的改动（只带改过的字段）。 */
import type { ProjectPackView, ProjectPacksChange } from '../../../../../../../shared/dto/projects'

export interface PackForm {
  readonly path: string
  readonly kind: ProjectPackView['kind']
  readonly uuid: string
  name: string
  description: string
  minEngine: string
}

export const formOf = (packs: readonly ProjectPackView[]): PackForm[] =>
  packs.map((p) => ({
    path: p.path,
    kind: p.kind,
    uuid: p.uuid,
    name: p.name,
    description: p.description,
    minEngine: p.minEngine
  }))

/** 各包版本不一致时为 true（保存版本后会统一）。 */
export const mixedVersions = (packs: readonly ProjectPackView[]): boolean =>
  new Set(packs.map((p) => p.version)).size > 1

/** 要提交的改动；没有改动时为 null。最低引擎版本留空表示不改。 */
export function packsChange(
  packs: readonly ProjectPackView[],
  form: { readonly version: string; readonly packs: readonly PackForm[] }
): ProjectPacksChange | null {
  const version = form.version.trim()
  const versionChanged = version !== '' && packs.some((p) => p.version !== version)
  const changed = form.packs.flatMap((f) => {
    const before = packs.find((p) => p.path === f.path)
    if (!before) return []
    const entry = {
      path: f.path,
      ...(f.name.trim() !== before.name ? { name: f.name.trim() } : {}),
      ...(f.description.trim() !== before.description ? { description: f.description.trim() } : {}),
      ...(f.minEngine.trim() && f.minEngine.trim() !== before.minEngine
        ? { minEngine: f.minEngine.trim() }
        : {})
    }
    return Object.keys(entry).length > 1 ? [entry] : []
  })
  if (!versionChanged && !changed.length) return null
  return {
    ...(versionChanged ? { version } : {}),
    ...(changed.length ? { packs: changed } : {})
  }
}
