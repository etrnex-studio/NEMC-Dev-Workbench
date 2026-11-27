/**
 * 世界类项目的世界修改：信息页改 level.dat 与 levelname.txt（写前备份、写后重新解析校验）、更换世界图标、
 * 给还没有世界的项目创建世界（项目根的包移进世界的容器），删除包列表中不属于项目的条目。
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join, posix } from 'node:path'
import {
  createNodeFileSystem,
  editLevelDat,
  findWorld,
  PACK_LIST_FILES,
  packListText,
  parseLevelDat,
  randomSeed,
  readPackList,
  worldFiles,
  type WorkbenchFile
} from '@workbench/workspace-core'
import { fail, isOk, isWorldType, ok, type PackKind, type Result } from '@workbench/shared'
import type { WorldChange, WorldSettingsInput } from '../../../../shared/dto/projects'
import { pathExists } from '../../../infra/fs-probe'
import { pickBytes } from '../info/projects.appearance'
import { writeMarker } from '../projects.marker'
import { syncLists } from './projects.packs'
import type { ProjectsDeps } from '../projects.ports'
import type { LoadedProject } from '../projects.view'
import { LEVEL_DAT_MAX, neverEntered, readSmall } from './projects.world'

const BACKUP_DIR = join('.mcwb', 'backup')
const ICON = 'world_icon.jpeg'
const ICON_SIDE = 800

const noWorld = () => fail('invalid', '项目里没有世界', { code: 'no_world' })
const unreadable = () =>
  fail('invalid', 'level.dat 无法读取，没有修改', { code: 'level_unreadable' })

async function worldDirOf(project: LoadedProject): Promise<Result<string>> {
  const world = await findWorld(project.dir, createNodeFileSystem())
  return world === null ? noWorld() : ok(join(project.dir, ...world.split('/')))
}

/** 写前把原来的 level.dat 存一份到 .mcwb/backup，并在 .mcwb/.gitignore 中忽略它（只在本机有效）。 */
async function backup(project: LoadedProject, bytes: Uint8Array): Promise<void> {
  const dir = join(project.dir, BACKUP_DIR)
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, `level-${Date.now()}.dat`), bytes)
  const ignore = join(project.dir, '.mcwb', '.gitignore')
  const text = await readFile(ignore, 'utf8').catch(() => '')
  const lines = text.split(/\r?\n/)
  if (!lines.includes('backup/')) {
    const sep = text && !text.endsWith('\n') ? '\n' : ''
    await writeFile(ignore, `${text}${sep}backup/\n`)
  }
}

export async function updateWorld(
  project: LoadedProject,
  change: WorldChange
): Promise<Result<null>> {
  const dir = await worldDirOf(project)
  if (!isOk(dir)) return dir
  const shape = change.seed !== undefined || change.generator !== undefined
  if (shape && !(await neverEntered(dir.value))) {
    return fail('invalid', '世界已经在游戏里进入过，不能再改种子与世界类型', {
      code: 'world_entered'
    })
  }
  const bytes = await readSmall(join(dir.value, 'level.dat'), LEVEL_DAT_MAX)
  const next = bytes ? editLevelDat(bytes, change) : null
  if (!bytes || !next || !parseLevelDat(next)) return unreadable()
  await backup(project, bytes)
  await writeFile(join(dir.value, 'level.dat'), next)
  await writeFile(join(dir.value, 'level.dat_old'), next)
  if (change.name !== undefined) await writeFile(join(dir.value, 'levelname.txt'), change.name)
  return ok(null)
}

/** 封面图片：工作台里设置的封面图片，没有时用第一个有 pack_icon.png 的包。 */
async function coverBytes(project: LoadedProject, file: WorkbenchFile): Promise<Uint8Array | null> {
  const cover = file.appearance.cover
  const candidates = [
    ...(cover?.source === 'image' ? [join(project.dir, '.mcwb', 'images', cover.file)] : []),
    ...file.packs.map((p) => join(project.dir, ...p.path.split('/'), 'pack_icon.png'))
  ]
  for (const path of candidates) {
    const bytes = await readFile(path).catch(() => null)
    if (bytes) return new Uint8Array(bytes)
  }
  return null
}

export async function setWorldIcon(
  project: LoadedProject,
  source: 'file' | 'cover',
  deps: Pick<ProjectsDeps, 'chooseFile' | 'images' | 'platform'>
): Promise<Result<null>> {
  const dir = await worldDirOf(project)
  if (!isOk(dir)) return dir
  if (!project.workbench) return fail('invalid', '项目标记不可用', { code: 'project_broken' })
  const picked =
    source === 'file'
      ? await pickBytes(deps, 'worldIcon')
      : ok(await coverBytes(project, project.workbench))
  if (!isOk(picked)) return picked
  if (!picked.value) return fail('invalid', '项目还没有封面图片', { code: 'no_cover_image' })
  const encoded = deps.images.encode(picked.value, { maxSide: ICON_SIDE, format: 'jpeg' })
  if (!encoded) return fail('invalid', '无法识别这张图片', { code: 'bad_image' })
  await writeFile(join(dir.value, ICON), encoded.bytes)
  return ok(null)
}

/** 项目根的包（不在 behavior_packs/、resource_packs/ 里）移进容器后的路径。 */
function containerPath(path: string, kind: PackKind): string | null {
  if (path === '.' || path.startsWith('behavior_packs/') || path.startsWith('resource_packs/')) {
    return null
  }
  return `${kind === 'behavior' ? 'behavior_packs' : 'resource_packs'}/${posix.basename(path)}`
}

/** 给还没有世界的世界类项目创建世界：世界放在项目根，项目根的包移进容器，写包列表。 */
export async function createWorld(
  project: LoadedProject,
  settings: WorldSettingsInput
): Promise<Result<null>> {
  const file = project.workbench
  if (!file || !isWorldType(file.type)) {
    return fail('invalid', '只有地图与联机大厅可以创建世界', { code: 'not_world_project' })
  }
  if (await findWorld(project.dir, createNodeFileSystem())) {
    return fail('invalid', '项目里已经有世界', { code: 'world_exists' })
  }
  if (file.packs.some((p) => p.path === '.')) {
    return fail('invalid', '包就在项目根，无法移进世界的容器', { code: 'pack_at_root' })
  }
  const moves = file.packs.flatMap((p) => {
    const to = containerPath(p.path, p.kind)
    return to ? [{ from: p.path, to }] : []
  })
  for (const m of moves) {
    if (await pathExists(join(project.dir, ...m.to.split('/')))) {
      return fail('invalid', '容器里已经有同名的文件夹', {
        code: 'pack_exists',
        params: { path: m.to }
      })
    }
  }
  for (const m of moves) {
    const target = join(project.dir, ...m.to.split('/'))
    await mkdir(dirname(target), { recursive: true })
    await rename(join(project.dir, ...m.from.split('/')), target)
  }
  const name = file.name
  const seed = settings.seed ?? randomSeed()
  const now = Math.floor(Date.now() / 1000)
  for (const f of worldFiles(name, { ...settings, seed, now })) {
    const target = join(project.dir, ...f.path.split('/'))
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, f.content)
  }
  const moved = new Map(moves.map((m) => [m.from, m.to]))
  const packs = file.packs.map((p) => ({ ...p, path: moved.get(p.path) ?? p.path }))
  await writeMarker(project.dir, { ...file, packs })
  return syncLists(project, packs)
}

/** 从包列表中删掉一条（例如指向项目里已经不存在的包）。 */
export async function removeListEntry(
  project: LoadedProject,
  input: { kind: PackKind; uuid: string }
): Promise<Result<null>> {
  const dir = await worldDirOf(project)
  if (!isOk(dir)) return dir
  const target = join(dir.value, PACK_LIST_FILES[input.kind])
  const current = await readPackList(target)
  if (current === null) {
    return fail('invalid', `${PACK_LIST_FILES[input.kind]} 不是有效的 JSON 数组`, {
      code: 'pack_list_unreadable',
      params: { file: PACK_LIST_FILES[input.kind] }
    })
  }
  const id = input.uuid.toLowerCase()
  const next = current.filter(
    (item) =>
      !(
        item &&
        typeof item === 'object' &&
        String((item as { pack_id?: unknown }).pack_id).toLowerCase() === id
      )
  )
  await writeFile(target, packListText(next), 'utf8')
  return ok(null)
}
