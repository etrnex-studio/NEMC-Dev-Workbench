/** .mcwb/workbench.json 中的关联、外观、推送设置与 UUID 改写表的读取与整理。 */
import { asObject, type JsonObject } from '../manifest/json-read'
import { invalid, object, text } from './field-read'
import { COVER_PRESETS, WORKBENCH_LIMITS } from './workbench-limits'
import type {
  WorkbenchAppearance,
  WorkbenchCover,
  WorkbenchPublish,
  WorkbenchRelation
} from './workbench.types'

const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/i
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** .mcwb/images 中允许的文件名。 */
const IMAGE_FILE = /^(cover|background)\.(png|jpg)$/

export const isProjectId = (value: string): boolean => ULID.test(value)

/** 关联中不合法的条目直接跳过：一条坏记录不应让整个项目变成“标记丢失”。 */
function readRelation(value: unknown): WorkbenchRelation | null {
  const obj = asObject(value)
  if (!obj || obj['type'] !== 'depends') return null
  const project = obj['project']
  const name = obj['name']
  if (typeof project !== 'string' || !ULID.test(project) || typeof name !== 'string') return null
  const repo = obj['repo']
  const safeRepo =
    typeof repo === 'string' && repo.startsWith('https://') && repo.length <= 512 ? repo : undefined
  return {
    type: 'depends',
    project: project.toUpperCase(),
    name: name.slice(0, WORKBENCH_LIMITS.name),
    ...(safeRepo ? { repo: safeRepo } : {})
  }
}

export function readRelations(value: unknown): WorkbenchRelation[] {
  if (!Array.isArray(value)) return []
  const out: WorkbenchRelation[] = []
  for (const item of value.slice(0, WORKBENCH_LIMITS.relations)) {
    const relation = readRelation(item)
    if (relation && !out.some((r) => r.project === relation.project)) out.push(relation)
  }
  return out
}

function readCover(value: unknown): WorkbenchCover | undefined {
  if (value === undefined) return undefined
  const obj = object(value, 'appearance.cover')
  if (obj['source'] === 'pack') return { source: 'pack' }
  if (obj['source'] === 'image') {
    const file = text(obj['file'], 'appearance.cover.file')
    if (!IMAGE_FILE.test(file)) invalid('appearance.cover.file', '不是允许的图片文件名')
    return { source: 'image', file }
  }
  const preset = obj['preset']
  if (obj['source'] !== 'gradient' || !Number.isInteger(preset)) {
    invalid('appearance.cover', '不是有效的封面')
  }
  return { source: 'gradient', preset: Math.abs(preset as number) % COVER_PRESETS }
}

export function readAppearance(value: unknown): WorkbenchAppearance {
  if (value === undefined) return {}
  const obj = object(value, 'appearance')
  const cover = readCover(obj['cover'])
  const background = obj['background']
  if (background !== undefined && (typeof background !== 'string' || !IMAGE_FILE.test(background)))
    invalid('appearance.background', '不是允许的图片文件名')
  return {
    ...(cover ? { cover } : {}),
    ...(typeof background === 'string' ? { background } : {})
  }
}

/** 源码 UUID 的快照：没有时为 undefined；有就必须是 UUID 数组，统一为小写、去重排序。 */
function readUuidList(value: unknown, field: string): string[] | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value)) invalid(field, '必须是数组')
  if (value.length > WORKBENCH_LIMITS.uuids) invalid(field, `最多 ${WORKBENCH_LIMITS.uuids} 项`)
  const list = value.map((uuid: unknown) => {
    if (typeof uuid !== 'string' || !UUID.test(uuid)) invalid(field, '必须是 UUID')
    return uuid.toLowerCase()
  })
  return [...new Set(list)].sort()
}

export function readPublish(value: unknown): WorkbenchPublish {
  const obj: JsonObject = value === undefined ? {} : object(value, 'publish')
  const sourceUuids = readUuidList(obj['sourceUuids'], 'publish.sourceUuids')
  const reset = obj['uuidsReset']
  if (reset !== undefined && typeof reset !== 'boolean')
    invalid('publish.uuidsReset', '必须是布尔值')
  return {
    uuidPerComponent: obj['uuidPerComponent'] !== false,
    ...(sourceUuids ? { sourceUuids } : {}),
    ...(reset ? { uuidsReset: true } : {})
  }
}

/** 推送设置的输出：空的快照与未重置时省略。 */
export const serializePublish = (publish: WorkbenchPublish): object => ({
  uuidPerComponent: publish.uuidPerComponent,
  sourceUuids: publish.sourceUuids?.length ? [...publish.sourceUuids].sort() : undefined,
  uuidsReset: publish.uuidsReset || undefined
})

/** UUID 改写表：键与值都是 UUID，统一为小写。 */
export function readUuidMap(value: unknown, field: string): Record<string, string> {
  if (value === undefined) return {}
  const obj = object(value, field)
  const entries = Object.entries(obj)
  if (entries.length > WORKBENCH_LIMITS.uuids) invalid(field, `最多 ${WORKBENCH_LIMITS.uuids} 项`)
  const out: Record<string, string> = {}
  for (const [from, to] of entries) {
    if (!UUID.test(from) || typeof to !== 'string' || !UUID.test(to)) invalid(field, '必须是 UUID')
    out[from.toLowerCase()] = to.toLowerCase()
  }
  return out
}

/** 序列化时按键排序，便于在 Git 中比较。 */
export const sortedMap = (map: Readonly<Record<string, string>>): Record<string, string> =>
  Object.fromEntries(Object.entries(map).sort(([a], [b]) => a.localeCompare(b)))

export function serializeAppearance(appearance: WorkbenchAppearance): object | undefined {
  const { cover, background } = appearance
  if (!cover && !background) return undefined
  return { cover, background }
}
