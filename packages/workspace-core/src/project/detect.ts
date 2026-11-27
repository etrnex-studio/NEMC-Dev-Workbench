import { join } from 'node:path'
import { isOk } from '@workbench/shared'
import { PROJECT_DIR, WORKBENCH_PATH } from '../config/project-dir'
import { parseWorkbench } from '../config/workbench'
import type { PackKind, ProjectType, WorkbenchFile } from '../config/workbench.types'
import { dirNames, hasEntry } from '../dir-entries'
import { packKind, readManifest, type ManifestPackKind } from '../manifest/manifest'
import { mapWorkType, parseWorkConfig } from '../mcstudio/work-config'
import type { DirEntry, FileSystemPort } from '../ports'

export type DetectionKind = 'workbench' | 'packs' | 'mcstudio' | 'none'

export interface DetectedPack {
  /** 相对所选目录、使用正斜杠的路径；包就在根目录时为 `.`。 */
  path: string
  kind: PackKind
  name: string
  uuid: string
  version: number[]
}

export interface Detection {
  kind: DetectionKind
  type: ProjectType | null
  packs: DetectedPack[]
  hasWorld: boolean
  /** 世界目录（相对所选目录）：`.` 为根目录；没有世界时为 null。 */
  world: string | null
  workbench: WorkbenchFile | null
  /** 跳过的包、无法读取的文件等说明；没有时为 null。 */
  reason: string | null
}

interface Context {
  readonly dir: string
  readonly fs: FileSystemPort
  readonly notes: string[]
}

type Probe = { pack: DetectedPack } | { skipped: ManifestPackKind; note: string } | null

/** 再进一层查找包的容器目录（世界与 MC Studio 作品的常见结构）。 */
const PACK_CONTAINERS = new Set(['behavior_packs', 'resource_packs'])
const SKIP_DIRS = new Set(['.git', 'node_modules', '.mcs', PROJECT_DIR])
const MAX_SUBDIRS = 200

const SKIPPED_LABEL: Readonly<Record<Exclude<ManifestPackKind, PackKind>, string>> = {
  world: '世界模板',
  skin: '皮肤包',
  unknown: '无法识别类型的包'
}

const label = (path: string): string => (path === '.' ? '根目录' : path)

async function probePack(ctx: Context, path: string): Promise<Probe> {
  const text = await ctx.fs.readText(join(ctx.dir, path, 'manifest.json'))
  if (text === null) return null
  const manifest = readManifest(text)
  if (!manifest) return { skipped: 'unknown', note: `${label(path)} 的 manifest.json 无法解析` }
  const kind = packKind(manifest)
  if (kind === 'behavior' || kind === 'resource') {
    const { name, uuid, version } = manifest.header
    return { pack: { path, kind, name, uuid, version } }
  }
  return { skipped: kind, note: `${label(path)} 是${SKIPPED_LABEL[kind]}，已跳过` }
}

const isWorld = (entries: readonly DirEntry[]): boolean =>
  hasEntry(entries, 'level.dat', 'file') && hasEntry(entries, 'db', 'dir')

const WORLD_SUBDIR = 'world'

/** 世界目录：根目录或 world/ 下同时有 level.dat 与 db/。 */
async function worldOf(ctx: Context, entries: readonly DirEntry[]): Promise<string | null> {
  if (isWorld(entries)) return '.'
  if (!hasEntry(entries, WORLD_SUBDIR, 'dir')) return null
  const inner = (await ctx.fs.list(join(ctx.dir, WORLD_SUBDIR))) ?? []
  return isWorld(inner) ? WORLD_SUBDIR : null
}

/** 容器目录（behavior_packs/、resource_packs/）里的各个包。 */
async function containerChildren(ctx: Context, path: string): Promise<string[]> {
  const inner = (await ctx.fs.list(join(ctx.dir, ...path.split('/')))) ?? []
  return dirNames(inner, SKIP_DIRS)
    .slice(0, MAX_SUBDIRS)
    .map((child) => `${path}/${child}`)
}

/** 候选包：根目录、一级子目录与根目录下的容器目录；世界在 world/ 下时再加上世界里的容器目录。 */
async function candidatePaths(
  ctx: Context,
  entries: readonly DirEntry[],
  world: string | null
): Promise<string[]> {
  const out = ['.']
  for (const name of dirNames(entries, SKIP_DIRS).slice(0, MAX_SUBDIRS)) {
    out.push(name)
    if (PACK_CONTAINERS.has(name.toLowerCase())) out.push(...(await containerChildren(ctx, name)))
  }
  if (world !== WORLD_SUBDIR) return out
  const inner = (await ctx.fs.list(join(ctx.dir, WORLD_SUBDIR))) ?? []
  for (const name of dirNames(inner, SKIP_DIRS)) {
    if (PACK_CONTAINERS.has(name.toLowerCase()))
      out.push(...(await containerChildren(ctx, `${WORLD_SUBDIR}/${name}`)))
  }
  return out
}

/** 世界目录中的世界模板 manifest 属于世界本身，不单独提示。 */
async function scanAll(
  ctx: Context,
  entries: readonly DirEntry[],
  world: string | null
): Promise<DetectedPack[]> {
  const packs: DetectedPack[] = []
  for (const path of await candidatePaths(ctx, entries, world)) {
    const probe = await probePack(ctx, path)
    if (!probe) continue
    if ('pack' in probe) packs.push(probe.pack)
    else if (!(world !== null && probe.skipped === 'world')) ctx.notes.push(probe.note)
  }
  return packs
}

/** 有世界时先识别为地图：地图与联机大厅从文件上分不出来，由用户在导入时改选。 */
function inferType(packs: readonly DetectedPack[], hasWorld: boolean): ProjectType | null {
  if (hasWorld) return 'map'
  if (packs.some((p) => p.kind === 'behavior')) return 'addon'
  return packs.length ? 'texture' : null
}

function result(ctx: Context, fields: Omit<Detection, 'reason'>): Detection {
  return { ...fields, reason: ctx.notes.length ? ctx.notes.join('；') : null }
}

async function verifyPacks(ctx: Context, file: WorkbenchFile): Promise<DetectedPack[]> {
  const packs: DetectedPack[] = []
  for (const declared of file.packs) {
    const probe = await probePack(ctx, declared.path)
    if (!probe) {
      ctx.notes.push(`${label(declared.path)} 缺少 manifest.json`)
      continue
    }
    if (!('pack' in probe)) {
      ctx.notes.push(probe.note)
      continue
    }
    if (probe.pack.kind !== declared.kind) {
      ctx.notes.push(
        `${label(declared.path)} 的类型与 .mcwb/workbench.json 不一致，以 manifest 为准`
      )
    }
    packs.push(probe.pack)
  }
  return packs
}

async function fromMcStudio(
  ctx: Context,
  entries: readonly DirEntry[],
  world: string | null
): Promise<Detection> {
  const hasWorld = world !== null
  const text = await ctx.fs.readText(join(ctx.dir, 'work.mcscfg'))
  const config = text === null ? null : parseWorkConfig(text)
  const mapped = config ? mapWorkType(config) : null
  if (!mapped) ctx.notes.push('work.mcscfg 无法解析')
  else if ('unsupported' in mapped) ctx.notes.push(mapped.unsupported)
  const packs = await scanAll(ctx, entries, world)
  let type = inferType(packs, hasWorld)
  if (mapped) type = 'type' in mapped ? mapped.type : null
  return result(ctx, { kind: 'mcstudio', type, packs, hasWorld, world, workbench: null })
}

async function fromPacks(
  ctx: Context,
  entries: readonly DirEntry[],
  world: string | null
): Promise<Detection> {
  const hasWorld = world !== null
  const packs = await scanAll(ctx, entries, world)
  const found = packs.length > 0 || hasWorld
  if (!found) ctx.notes.push('没有找到 .mcwb/workbench.json、work.mcscfg 或可识别的 manifest.json')
  const type = inferType(packs, hasWorld)
  const kind = found ? 'packs' : 'none'
  return result(ctx, { kind, type, packs, hasWorld, world, workbench: null })
}

/** 识别目录中的项目：.mcwb/workbench.json 优先，其次 MC Studio 作品，最后按 manifest 识别包。 */
export async function detectProject(dir: string, fs: FileSystemPort): Promise<Detection> {
  const ctx: Context = { dir, fs, notes: [] }
  const entries = await fs.list(dir)
  if (!entries) {
    ctx.notes.push('目录不存在或无法读取')
    const none = { kind: 'none' as const, type: null, hasWorld: false, world: null }
    return result(ctx, { ...none, packs: [], workbench: null })
  }
  const world = await worldOf(ctx, entries)
  const hasWorld = world !== null
  const marker = hasEntry(entries, PROJECT_DIR, 'dir')
    ? await fs.readText(join(dir, WORKBENCH_PATH))
    : null
  if (marker !== null) {
    const parsed = parseWorkbench(marker)
    if (isOk(parsed)) {
      const file = parsed.value
      const packs = await verifyPacks(ctx, file)
      const type = file.type
      return result(ctx, { kind: 'workbench', type, packs, hasWorld, world, workbench: file })
    }
    ctx.notes.push(`.mcwb/workbench.json 无法使用：${parsed.message}`)
  }
  if (hasEntry(entries, 'work.mcscfg', 'file')) return fromMcStudio(ctx, entries, world)
  return fromPacks(ctx, entries, world)
}

/** 项目里的世界目录（相对项目根，`.` 为项目根）；没有世界时为 null。 */
export async function findWorld(dir: string, fs: FileSystemPort): Promise<string | null> {
  const entries = await fs.list(dir)
  return entries ? worldOf({ dir, fs, notes: [] }, entries) : null
}

/** 不看标记，重新识别目录里的全部包（登记后增删了包时使用）；notes 为跳过的包等说明。 */
export async function scanPacks(
  dir: string,
  fs: FileSystemPort
): Promise<{ packs: DetectedPack[]; notes: string[] }> {
  const ctx: Context = { dir, fs, notes: [] }
  const entries = await fs.list(dir)
  if (!entries) return { packs: [], notes: ['目录不存在或无法读取'] }
  const packs = await scanAll(ctx, entries, await worldOf(ctx, entries))
  return { packs, notes: ctx.notes }
}
