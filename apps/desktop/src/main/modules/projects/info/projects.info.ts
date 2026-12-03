/**
 * 项目信息的修改：名称、简介、标签与类型写在 .mcwb（名称与类型同时更新索引），各包的名称、描述、版本与最低引擎版本写在 manifest。
 * 改名不移动目录；类型只能在同一类内切换；manifest 先全部算好再一起写入，任何一个包无法解析时都不改。
 */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { writeAtomically } from '../../../infra/json-store'
import {
  createNodeFileSystem,
  editHeader,
  sameUuids,
  scanProjectPacks,
  sourceUuidsOf,
  WORKBENCH_LIMITS,
  type HeaderChange,
  type WorkbenchPack
} from '@workbench/workspace-core'
import { fail, ok, type Result, sameFamily } from '@workbench/shared'
import type { ProjectInfoChange, ProjectPacksChange } from '../../../../shared/dto/projects'
import type { IndexAccess } from '../projects.index'
import { writeMarker } from '../projects.marker'
import { readManifests } from '../packaging/projects.package'
import { syncLists } from '../world/projects.packs'
import { resetPushUuids } from '../packaging/projects.push-uuids'
import type { LoadedProject } from '../projects.view'

const versionOf = (text: string): number[] => text.split('.').map(Number)

/** 标签去掉首尾空白、空项与重复（不区分大小写），保留原顺序。 */
function cleanTags(tags: readonly string[]): string[] {
  const seen = new Set<string>()
  return tags
    .map((t) => t.trim())
    .filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()))
}

export async function updateInfo(
  project: LoadedProject,
  index: IndexAccess,
  change: ProjectInfoChange
): Promise<Result<null>> {
  const { workbench } = project
  if (!workbench) return fail('invalid', '项目标记不可用', { code: 'project_broken' })
  const next = {
    ...workbench,
    name: change.name?.trim() ?? workbench.name,
    description: change.description?.trim() ?? workbench.description,
    tags: change.tags ? cleanTags(change.tags) : workbench.tags,
    type: change.type ?? workbench.type
  }
  if (!next.name) return fail('invalid', '项目名称不能为空', { code: 'name_required' })
  if (!sameFamily(workbench.type, next.type)) {
    return fail('invalid', '项目类型只能在地图与联机大厅、附加包与材质包之间切换', {
      code: 'type_family'
    })
  }
  await writeMarker(project.dir, next)
  if (next.name !== workbench.name || next.type !== workbench.type) {
    await index.update((file) => ({
      ...file,
      projects: file.projects.map((p) =>
        p.id === workbench.id ? { ...p, name: next.name, type: next.type } : p
      )
    }))
  }
  return ok(null)
}

/**
 * 重新识别项目里的包，更新 .mcwb 的包列表：仍在的包保持原来的顺序，新识别到的追加在后面，找不到的移除。
 * 用于登记之后又增删了包（例如加入第二个行为包）；打包、测试与信息页都以这个列表为准。
 */
export async function rescanPacks(project: LoadedProject): Promise<Result<null>> {
  const { workbench } = project
  if (!workbench) return fail('invalid', '项目标记不可用', { code: 'project_broken' })
  const { packs } = await scanProjectPacks(project.dir, createNodeFileSystem())
  const found = new Map(packs.map((p) => [p.path, p.kind]))
  const kept = workbench.packs.filter((p) => found.has(p.path))
  const keptPaths = new Set(kept.map((p) => p.path))
  const added: WorkbenchPack[] = packs
    .filter((p) => !keptPaths.has(p.path))
    .map((p) => ({ path: p.path, kind: p.kind }))
  const next = [...kept.map((p) => ({ ...p, kind: found.get(p.path) ?? p.kind })), ...added]
  const registered = next.slice(0, WORKBENCH_LIMITS.packs)
  const marker = { ...workbench, packs: registered }
  // 增删了包时源码的 UUID 跟着变，推送的 UUID 设置重新选择
  const before = sourceUuidsOf(await readManifests(project.dir, workbench.packs))
  const after = sourceUuidsOf(await readManifests(project.dir, registered))
  await writeMarker(project.dir, sameUuids(before, after) ? marker : resetPushUuids(marker))
  return syncLists(project, registered)
}

/** 一个包要改的 header 字段；版本对所有包一起改。 */
function headerChange(path: string, change: ProjectPacksChange): HeaderChange {
  const pack = change.packs?.find((p) => p.path === path)
  return {
    ...(change.version ? { version: versionOf(change.version) } : {}),
    ...(pack?.name !== undefined ? { name: pack.name.trim() } : {}),
    ...(pack?.description !== undefined ? { description: pack.description.trim() } : {}),
    ...(pack?.minEngine ? { minEngineVersion: versionOf(pack.minEngine) } : {})
  }
}

export async function updatePacks(
  project: LoadedProject,
  change: ProjectPacksChange
): Promise<Result<null>> {
  const packs = project.workbench?.packs ?? []
  const unknown = change.packs?.find((p) => !packs.some((pack) => pack.path === p.path))
  if (unknown) {
    return fail('invalid', `项目里没有这个包：${unknown.path}`, {
      code: 'unknown_pack',
      params: { path: unknown.path }
    })
  }
  const writes: { file: string; text: string }[] = []
  for (const pack of packs) {
    const file = join(project.dir, pack.path, 'manifest.json')
    const text = await readFile(file, 'utf8').catch(() => null)
    const next = text === null ? null : editHeader(text, headerChange(pack.path, change))
    if (next === null) {
      return fail('invalid', `${pack.path}/manifest.json 无法读取或没有 header`, {
        code: 'manifest_unreadable',
        params: { path: pack.path }
      })
    }
    if (next !== text) writes.push({ file, text: next })
  }
  for (const w of writes) await writeAtomically(w.file, w.text)
  // 包列表里记着各包的版本
  return change.version && project.workbench
    ? syncLists(project, project.workbench.packs)
    : ok(null)
}
