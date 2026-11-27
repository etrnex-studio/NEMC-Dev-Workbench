/** 世界的 world_*_packs.json 与世界里的包是否一致：uuid、version 与 "type": "Addon"（资源上传规则）。 */
import type { PackKind } from '@workbench/shared'
import { asObject, readString, readVersion } from '../../manifest/json-read'
import { parseJsonc } from '../../manifest/jsonc'
import { PACK_LIST_FILES } from '../../packs/pack-lists'
import { finding, type ReviewFinding } from '../finding'
import { joinPath } from '../layout'
import { decodeUtf8, MAX_TEXT, type PackInfo, type StageContext } from './context'

interface ListEntry {
  readonly uuid: string
  readonly version: readonly number[]
  readonly type: string
}

async function readList(ctx: StageContext, path: string): Promise<ListEntry[]> {
  const bytes = await ctx.index.tree.read(path, MAX_TEXT)
  const text = bytes ? decodeUtf8(bytes) : null
  const value = text === null ? null : parseJsonc(text)
  if (!Array.isArray(value)) return []
  return value.flatMap((item: unknown) => {
    const obj = asObject(item)
    const uuid = obj ? readString(obj['pack_id']).trim().toLowerCase() : ''
    if (!obj || !uuid) return []
    return [{ uuid, version: readVersion(obj['version']), type: readString(obj['type']) }]
  })
}

const sameVersion = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === b.length && a.every((n, i) => n === b[i])

type Problem = 'missing' | 'version' | 'type'

function problemOf(entry: ListEntry | undefined, version: readonly number[]): Problem | null {
  if (!entry) return 'missing'
  if (!sameVersion(entry.version, version)) return 'version'
  return entry.type === 'Addon' ? null : 'type'
}

export async function packListFindings(
  ctx: StageContext,
  input: { world: string; kind: PackKind; packs: readonly PackInfo[] }
): Promise<ReviewFinding[]> {
  const name = PACK_LIST_FILES[input.kind]
  const path = joinPath(input.world, name)
  const exists = ctx.index.entry(path)?.dir === false
  const entries = exists ? await readList(ctx, path) : []
  const out: ReviewFinding[] = []
  const uuids = new Set<string>()
  for (const pack of input.packs) {
    const header = pack.manifest?.header
    if (!header?.uuid) continue
    uuids.add(header.uuid)
    const problem = problemOf(
      entries.find((e) => e.uuid === header.uuid),
      header.version
    )
    if (!problem) continue
    const file = exists ? path : pack.manifestPath
    out.push(
      finding('pack-list-mismatch', { file, params: { list: name, uuid: header.uuid, problem } })
    )
  }
  for (const entry of entries) {
    if (uuids.has(entry.uuid)) continue
    const params = { list: name, uuid: entry.uuid, problem: 'unknown' }
    out.push(finding('pack-list-mismatch', { file: path, params }))
  }
  return out
}
