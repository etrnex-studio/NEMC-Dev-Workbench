/**
 * 世界类项目（地图、联机大厅）的世界信息：levelname.txt、level.dat 的摘要、世界图标与世界启用的包。
 * 只读；某一项读取失败时该项为 null 或空列表。修改见 projects.world-edit.ts。
 */
import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { createNodeFileSystem, findWorld, parseLevelDat } from '@workbench/workspace-core'
import type { ProjectPackView, WorldInfoView, WorldPackView } from '../../../../shared/dto/projects'
import { pathExists } from '../../../infra/fs-probe'

// level.dat 通常只有几 KB；超过上限的不读
export const LEVEL_DAT_MAX = 1024 * 1024
const LIST_MAX = 256 * 1024
const NAME_MAX = 200

const PACK_LISTS = [
  { file: 'world_behavior_packs.json', kind: 'behavior' },
  { file: 'world_resource_packs.json', kind: 'resource' }
] as const

export async function readSmall(path: string, max: number): Promise<Buffer | null> {
  const info = await stat(path).catch(() => null)
  if (!info?.isFile() || info.size > max) return null
  return readFile(path).catch(() => null)
}

async function levelName(dir: string): Promise<string | null> {
  const bytes = await readSmall(join(dir, 'levelname.txt'), NAME_MAX * 4)
  const line = bytes?.toString('utf8').split(/\r?\n/)[0]?.trim()
  return line ? line.slice(0, NAME_MAX) : null
}

/** db/ 里除占位文件外没有内容：世界还没在游戏里进入过。 */
export async function neverEntered(worldDir: string): Promise<boolean> {
  const names = await readdir(join(worldDir, 'db')).catch(() => [] as string[])
  return names.every((name) => name === '.gitkeep')
}

const versionText = (value: unknown): string =>
  Array.isArray(value) && value.every((v) => typeof v === 'number') ? value.join('.') : ''

/** 一个包列表文件的各项；文件不存在或不是 JSON 数组时为空。 */
async function packList(
  dir: string,
  list: (typeof PACK_LISTS)[number],
  names: ReadonlyMap<string, string>
): Promise<WorldPackView[]> {
  const bytes = await readSmall(join(dir, list.file), LIST_MAX)
  let items: unknown
  try {
    items = bytes ? JSON.parse(bytes.toString('utf8')) : null
  } catch {
    return []
  }
  if (!Array.isArray(items)) return []
  return items.flatMap((item: unknown): WorldPackView[] => {
    if (!item || typeof item !== 'object') return []
    const entry = item as Record<string, unknown>
    const uuid = typeof entry['pack_id'] === 'string' ? entry['pack_id'] : ''
    if (!uuid) return []
    const type = typeof entry['type'] === 'string' ? entry['type'] : null
    const name = names.get(uuid.toLowerCase()) ?? null
    return [{ kind: list.kind, uuid, version: versionText(entry['version']), name, type }]
  })
}

export async function worldInfo(
  projectDir: string,
  packs: readonly ProjectPackView[]
): Promise<WorldInfoView> {
  const world = await findWorld(projectDir, createNodeFileSystem())
  if (world === null) {
    return {
      path: null,
      levelName: null,
      level: null,
      neverEntered: true,
      hasIcon: false,
      packs: []
    }
  }
  const dir = join(projectDir, ...world.split('/'))
  const names = new Map(packs.map((p) => [p.uuid.toLowerCase(), p.name]))
  const [name, levelDat, hasIcon, fresh, lists] = await Promise.all([
    levelName(dir),
    readSmall(join(dir, 'level.dat'), LEVEL_DAT_MAX),
    pathExists(join(dir, 'world_icon.jpeg')),
    neverEntered(dir),
    Promise.all(PACK_LISTS.map((list) => packList(dir, list, names)))
  ])
  return {
    path: world,
    levelName: name,
    level: levelDat ? parseLevelDat(levelDat) : null,
    neverEntered: fresh,
    hasIcon,
    packs: lists.flat()
  }
}
