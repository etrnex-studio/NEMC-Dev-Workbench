/**
 * 包的登记：添加、移除与包列表的同步；位置按类型档案（世界类在世界的容器里，其他在项目根）。
 * 所有改动包的操作最后都经 syncLists 更新列表（项目模型 §7.3），增删包时重置推送的 UUID 设置。
 */
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import {
  createNodeFileSystem,
  findWorld,
  packFiles,
  planPackLists,
  readManifest,
  syncPackLists,
  type PackListWrite,
  type WorkbenchFile,
  type WorkbenchPack
} from '@workbench/workspace-core'
import {
  fail,
  isOk,
  isWorldType,
  ok,
  PROJECT_KINDS,
  type PackKind,
  type Result
} from '@workbench/shared'
import { pathExists } from '../../../infra/fs-probe'
import { writeMarker } from '../projects.marker'
import { resetPushUuids } from '../packaging/projects.push-uuids'
import type { LoadedProject } from '../projects.view'

/** 包文件夹名：只用小写字母、数字与下划线，避免中文路径被平台拒绝。 */
const PACK_FOLDER = /^[a-z0-9_]{1,40}$/

const CONTAINERS: Readonly<Record<PackKind, string>> = {
  behavior: 'behavior_packs',
  resource: 'resource_packs'
}

const ready = (project: LoadedProject): Result<WorkbenchFile> =>
  project.workbench
    ? ok(project.workbench)
    : fail('invalid', '项目标记不可用', { code: 'project_broken' })

const join2 = (base: string, path: string): string => (base === '.' ? path : `${base}/${path}`)

/** 列表文件与新包的位置：世界类项目为世界目录（还没有世界时为项目根），其他为项目根。 */
async function baseOf(project: LoadedProject, file: WorkbenchFile): Promise<string> {
  if (!isWorldType(file.type)) return '.'
  return (await findWorld(project.dir, createNodeFileSystem())) ?? '.'
}

/** 按 .mcwb 的包更新两个列表文件；dropped 为刚移除的包的 uuid。 */
export async function syncLists(
  project: LoadedProject,
  packs: readonly WorkbenchPack[],
  dropped: ReadonlySet<string> = new Set()
): Promise<Result<null>> {
  const file = ready(project)
  if (!isOk(file)) return file
  const listDir = await baseOf(project, file.value)
  const done = await syncPackLists({ dir: project.dir, listDir, packs, dropped })
  return isOk(done) ? ok(null) : done
}

/** 只算出列表文件的新内容（rel 为相对项目根的路径），与其他文件一起写入；renamed 与 pending 见 planPackLists。 */
export async function planLists(
  project: LoadedProject,
  file: WorkbenchFile,
  change: { renamed: ReadonlyMap<string, string>; pending: ReadonlyMap<string, string> }
): Promise<Result<(PackListWrite & { rel: string })[]>> {
  const listDir = await baseOf(project, file)
  const planned = await planPackLists({ dir: project.dir, listDir, packs: file.packs, ...change })
  if (!isOk(planned)) return planned
  return ok(planned.value.map((w) => ({ ...w, rel: join2(listDir, w.name) })))
}

/** 在容器（或项目根）里按模板新建一个包，登记到 .mcwb 并更新列表。 */
export async function addPack(
  project: LoadedProject,
  input: { kind: PackKind; name: string; folder: string }
): Promise<Result<null>> {
  const file = ready(project)
  if (!isOk(file)) return file
  if (!PROJECT_KINDS[file.value.type].packKinds.includes(input.kind)) {
    return fail('invalid', '这种项目不能添加这类包', { code: 'pack_kind_not_allowed' })
  }
  if (!PACK_FOLDER.test(input.folder)) {
    return fail('invalid', '文件夹名只能用小写字母、数字与下划线', { code: 'pack_folder_invalid' })
  }
  const base = await baseOf(project, file.value)
  const world = isWorldType(file.value.type)
  const dir = world ? join2(base, `${CONTAINERS[input.kind]}/${input.folder}`) : input.folder
  if (await pathExists(join(project.dir, ...dir.split('/')))) {
    return fail('invalid', '这个文件夹已经存在', { code: 'pack_exists', params: { path: dir } })
  }
  const spec = { dir, kind: input.kind, name: input.name.trim() || input.folder, description: '' }
  const files = packFiles({
    ...spec,
    headerUuid: randomUUID(),
    moduleUuid: randomUUID(),
    dependencies: []
  })
  for (const f of files) {
    const target = join(project.dir, ...f.path.split('/'))
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, f.content)
  }
  const packs = [...file.value.packs, { path: dir, kind: input.kind }]
  // 新包带来新的 UUID：推送的 UUID 设置重新选择
  await writeMarker(project.dir, resetPushUuids({ ...file.value, packs }))
  return syncLists(project, packs)
}

/** 从项目移除一个包：文件夹移到回收站，从 .mcwb 与列表中删掉。 */
export async function removePack(
  project: LoadedProject,
  path: string,
  deps: {
    readonly trash: (path: string) => Promise<Result<null>>
    readonly hasRunning?: (projectId: string) => boolean
  }
): Promise<Result<null>> {
  const file = ready(project)
  if (!isOk(file)) return file
  if (deps.hasRunning?.(project.card.id)) {
    return fail('invalid', '这个项目有测试正在运行，请先结束', { code: 'project_running' })
  }
  if (path === '.' || !file.value.packs.some((p) => p.path === path)) {
    return fail('invalid', '找不到这个包', { code: 'unknown_pack', params: { path } })
  }
  const source = join(project.dir, ...path.split('/'))
  const manifest = readManifest(
    await readFile(join(source, 'manifest.json'), 'utf8').catch(() => '')
  )
  const trashed = await deps.trash(source)
  if (!isOk(trashed)) return trashed
  const packs = file.value.packs.filter((p) => p.path !== path)
  await writeMarker(project.dir, resetPushUuids({ ...file.value, packs }))
  const dropped = new Set(manifest ? [manifest.header.uuid.toLowerCase()] : [])
  return syncLists(project, packs, dropped)
}
