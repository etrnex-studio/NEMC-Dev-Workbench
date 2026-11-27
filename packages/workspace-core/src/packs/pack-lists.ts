/**
 * 包列表 world_*_packs.json（官方格式：数组，每项 pack_id 为 manifest header 的 uuid、type 为 Addon、version）。
 * 项目自己的包按 manifest 写入；文件里不属于项目的条目原样保留，顺序不变（项目模型 §7.3）。
 */
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fail, isOk, ok, type PackKind, type Result } from '@workbench/shared'
import { readManifest } from '../manifest/manifest'

export const PACK_LIST_FILES: Readonly<Record<PackKind, string>> = {
  behavior: 'world_behavior_packs.json',
  resource: 'world_resource_packs.json'
}

export interface PackListEntry {
  readonly pack_id: string
  readonly type: string
  readonly version: readonly number[]
}

/** 项目里的一个包在列表中的样子。 */
export interface OwnPack {
  readonly kind: PackKind
  readonly uuid: string
  readonly version: readonly number[]
}

const ADDON = 'Addon'

const idOf = (item: unknown): string | null =>
  item && typeof item === 'object' && typeof (item as { pack_id?: unknown }).pack_id === 'string'
    ? (item as { pack_id: string }).pack_id.toLowerCase()
    : null

/** 合并时的额外改动（uuid 均为小写）：dropped 为刚移除的包，renamed 为换了 uuid 的包（原 uuid → 新 uuid）。 */
export interface ListChange {
  readonly dropped?: ReadonlySet<string>
  readonly renamed?: ReadonlyMap<string, string>
}

const entryOf = (p: OwnPack): PackListEntry => ({
  pack_id: p.uuid,
  type: ADDON,
  version: [...p.version]
})

/** 条目对应的 uuid：换了 uuid 的包按新的算。 */
function idAfter(item: unknown, change: ListChange): string | null {
  const id = idOf(item)
  return id ? (change.renamed?.get(id) ?? id) : null
}

/**
 * 合并出新的列表：已有条目按原顺序，项目自己的包换成最新的 uuid 与版本（换了 uuid 的包留在原位），
 * dropped 中的删掉，其余条目保留；还没在列表里的项目包追加在末尾。
 */
export function mergePackList(
  current: readonly unknown[],
  own: readonly OwnPack[],
  change: ListChange = {}
): unknown[] {
  const byId = new Map(own.map((p) => [p.uuid.toLowerCase(), p]))
  const written = new Set<string>()
  const out: unknown[] = []
  for (const item of current) {
    const id = idAfter(item, change)
    if (id && change.dropped?.has(id)) continue
    const mine = id ? byId.get(id) : undefined
    if (!id || !mine) {
      out.push(item)
      continue
    }
    if (written.has(id)) continue
    written.add(id)
    out.push(entryOf(mine))
  }
  for (const [id, p] of byId) if (!written.has(id)) out.push(entryOf(p))
  return out
}

/** 与官方示例一致的写法：4 空格缩进，文件末尾换行。 */
export const packListText = (entries: readonly unknown[]): string =>
  `${JSON.stringify(entries, null, 4)}\n`

/** 读出列表文件；不存在时为空数组，内容不是 JSON 数组时为 null（不覆盖）。 */
export async function readPackList(file: string): Promise<unknown[] | null> {
  const text = await readFile(file, 'utf8').catch(() => null)
  if (text === null || !text.trim()) return []
  try {
    const value: unknown = JSON.parse(text.replace(/^\uFEFF/, ''))
    return Array.isArray(value) ? value : null
  } catch {
    return null
  }
}

/** 读各包 manifest 的 header（pending 中有的用它）；读不到的包跳过。 */
async function ownPacks(input: SyncInput): Promise<OwnPack[]> {
  const out: OwnPack[] = []
  for (const pack of input.packs) {
    const file = join(input.dir, ...pack.path.split('/'), 'manifest.json')
    const text = input.pending?.get(pack.path) ?? (await readFile(file, 'utf8').catch(() => ''))
    const manifest = readManifest(text)
    if (manifest)
      out.push({ kind: pack.kind, uuid: manifest.header.uuid, version: manifest.header.version })
  }
  return out
}

export interface SyncInput {
  /** 项目根目录。 */
  readonly dir: string
  /** 列表文件所在的目录（世界目录或项目根），相对项目根，`.` 为项目根。 */
  readonly listDir: string
  readonly packs: readonly { path: string; kind: PackKind }[]
  /** 刚移除的包的 uuid：从列表中删掉。 */
  readonly dropped?: ReadonlySet<string>
  /** 换了 uuid 的包（原 uuid → 新 uuid）：列表中的条目留在原位。 */
  readonly renamed?: ReadonlyMap<string, string>
  /** 还没写入的 manifest 内容（包路径 → 文本），先算好再和其他文件一起写入时使用。 */
  readonly pending?: ReadonlyMap<string, string>
}

/** 要写的列表文件：name 为文件名。 */
export interface PackListWrite {
  readonly file: string
  readonly name: string
  readonly text: string
}

const lower = (ids: Iterable<string> = []): string[] => [...ids].map((id) => id.toLowerCase())

/** 算出两个列表文件的新内容，只列出有变化的；任何一个文件无法解析时返回失败。 */
export async function planPackLists(input: SyncInput): Promise<Result<PackListWrite[]>> {
  const own = await ownPacks(input)
  const base = join(input.dir, ...input.listDir.split('/'))
  const change: ListChange = {
    dropped: new Set(lower(input.dropped)),
    renamed: new Map([...(input.renamed ?? [])].map(([a, b]) => [a.toLowerCase(), b.toLowerCase()]))
  }
  const writes: PackListWrite[] = []
  for (const kind of Object.keys(PACK_LIST_FILES) as PackKind[]) {
    const name = PACK_LIST_FILES[kind]
    const file = join(base, name)
    const current = await readPackList(file)
    if (current === null) {
      return fail('invalid', `${name} 不是有效的 JSON 数组，没有修改`, {
        code: 'pack_list_unreadable',
        params: { file: name }
      })
    }
    const mine = own.filter((p) => p.kind === kind)
    const text = packListText(mergePackList(current, mine, change))
    const before = await readFile(file, 'utf8').catch(() => null)
    if (before !== text) writes.push({ file, name, text })
  }
  return ok(writes)
}

/** 按项目的包更新两个列表文件；内容没变的不写。任何一个文件无法解析时都不写。 */
export async function syncPackLists(input: SyncInput): Promise<Result<{ changed: boolean }>> {
  const planned = await planPackLists(input)
  if (!isOk(planned)) return planned
  for (const w of planned.value) await writeFile(w.file, w.text, 'utf8')
  return ok({ changed: planned.value.length > 0 })
}
