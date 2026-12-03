import {
  checkProject,
  loadBedrockProject,
  workbenchForRegistration,
  type FileSystemPort
} from '@workbench/workspace-core'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import { entryPath, findEntry, type IndexAccess } from './projects.index'
import { writeMarker } from './projects.marker'
import type { ProjectsDeps } from './projects.ports'
import type { ProjectEntry } from './projects.schema'
import { readWorkbench } from './projects.view'

export async function removeEntry(index: IndexAccess, id: string): Promise<Result<null>> {
  const entry = findEntry(await index.read(), id)
  if (!isOk(entry)) return entry
  await index.update((f) => ({ ...f, projects: f.projects.filter((p) => p.id !== id) }))
  return ok(null)
}

/** 只删除资源库内的项目：移到系统回收站；外部项目的文件不由工作台删除。有测试运行时按 stopRunning 决定拒绝或先停止。 */
export async function deleteProject(
  deps: ProjectsDeps,
  index: IndexAccess,
  input: { id: string; confirmName: string; name: string; stopRunning?: boolean }
): Promise<Result<null>> {
  const entry = findEntry(await index.read(), input.id)
  if (!isOk(entry)) return entry
  if (entry.value.location.kind !== 'library') {
    return fail('invalid', '外部项目只能从工作台移除，文件由你自行处理', {
      code: 'external_delete'
    })
  }
  if (input.confirmName !== input.name)
    return fail('invalid', '输入的项目名不一致', { code: 'confirm_mismatch' })
  if (deps.testing?.hasRunning(input.id)) {
    if (!input.stopRunning) {
      return fail('invalid', '这个项目有测试正在运行，请先结束', { code: 'project_running' })
    }
    const stopped = await deps.testing.stopForProject(input.id)
    if (!isOk(stopped)) return stopped
  }
  const trashed = await deps.trash(entryPath(entry.value, index.dirs))
  if (!isOk(trashed)) return trashed
  return removeEntry(index, input.id)
}

/** 重新定位：所选目录中的标记必须属于这个项目；资源库外的目录登记为外部项目。 */
export async function relocate(
  deps: ProjectsDeps,
  index: IndexAccess,
  input: { id: string; fs: FileSystemPort }
): Promise<Result<ProjectEntry>> {
  const entry = findEntry(await index.read(), input.id)
  if (!isOk(entry)) return entry
  const chosen = await deps.chooseDir('projectLocation')
  if (!isOk(chosen)) return chosen
  const health = await checkProject({ dir: chosen.value, expectedId: input.id }, input.fs)
  if (health !== 'ok') {
    return fail('invalid', '所选文件夹里不是这个项目（.mcwb/workbench.json 缺失或不一致）', {
      code: 'relocate_mismatch'
    })
  }
  const next: ProjectEntry = { ...entry.value, location: { kind: 'external', path: chosen.value } }
  await index.update((f) => ({
    ...f,
    projects: f.projects.map((p) => (p.id === input.id ? next : p))
  }))
  return ok(next)
}

/** 按登记信息重写标记：目录必须存在；包按目录内容重新识别，已被替换的项目改为沿用目录中的项目。 */
export async function repair(
  deps: ProjectsDeps,
  index: IndexAccess,
  input: { id: string; fs: FileSystemPort }
): Promise<Result<ProjectEntry>> {
  const entry = findEntry(await index.read(), input.id)
  if (!isOk(entry)) return entry
  const dir = entryPath(entry.value, index.dirs)
  const health = await checkProject({ dir, expectedId: input.id }, input.fs)
  if (health === 'missing_dir')
    return fail('invalid', '找不到项目目录，请重新定位', { code: 'missing_dir' })
  if (health === 'mismatch') {
    const other = await readWorkbench(input.fs, dir)
    if (!other) return fail('invalid', '目录中的标记无法读取', { code: 'marker_invalid' })
    const next = { ...entry.value, id: other.id, name: other.name, type: other.type }
    await index.update((f) => ({
      ...f,
      projects: f.projects.map((p) => (p.id === input.id ? next : p))
    }))
    return ok(next)
  }
  const structure = await loadBedrockProject(dir, input.fs)
  // 标记丢失时以登记里记下的类型为准：识别结果分不出联机大厅，没有世界的地图也会被识别成附加包
  const file = workbenchForRegistration(structure, {
    id: entry.value.id,
    name: entry.value.name,
    workbenchVersion: deps.appVersion,
    type: entry.value.type ?? undefined
  })
  await writeMarker(dir, file)
  return ok(entry.value)
}
