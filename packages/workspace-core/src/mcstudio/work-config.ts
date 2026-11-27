import type { ProjectType } from '../config/workbench.types'
import { asObject, readNumber, readString, type JsonObject } from '../manifest/json-read'
import { parseJsonc } from '../manifest/jsonc'

export type WorkLanguage = 'cpp' | 'java' | 'unknown'

/** MC Studio 作品配置 work.mcscfg 中导入用得到的字段。 */
export interface WorkConfig {
  uid: string
  name: string
  description: string
  /** 作品类型编号，缺失时为 -1。 */
  type: number
  typeName: string
  language: WorkLanguage
  customWorkDir: string
  versions: string[]
  tags: string[]
  /** 毫秒时间戳。 */
  updatedAt: number | null
}

export type WorkTypeMapping = { type: ProjectType } | { unsupported: string }

/** 下标即类型编号。 */
const TYPE_NAMES = [
  'All',
  'Map',
  'Mod',
  'Material',
  'Light',
  'Skin',
  'GamePlay',
  'AddOn',
  'MultiMap',
  'ResourcePack',
  'Other'
] as const

const NOT_IMPORTABLE = '该类型的作品内容不确定，无法导入'

const MAPPING = new Map<string, WorkTypeMapping>([
  ['Map', { type: 'map' }],
  ['MultiMap', { type: 'lobby' }],
  ['AddOn', { type: 'addon' }],
  ['Mod', { type: 'addon' }],
  ['GamePlay', { type: 'addon' }],
  ['Material', { type: 'texture' }],
  ['ResourcePack', { type: 'texture' }],
  ['Light', { unsupported: '尚未提供光影作品的导入' }],
  ['Skin', { unsupported: '尚未提供皮肤作品的导入' }],
  ['Other', { unsupported: NOT_IMPORTABLE }],
  ['All', { unsupported: NOT_IMPORTABLE }]
])

/** 先按原样取键，再接受首字母小写与全小写的写法。 */
function field(obj: JsonObject, key: string): unknown {
  const variants = [key, key.charAt(0).toLowerCase() + key.slice(1), key.toLowerCase()]
  const found = variants.find((variant) => Object.hasOwn(obj, variant))
  return found === undefined ? undefined : obj[found]
}

function readInt(value: unknown): number | null {
  const n = readNumber(value)
  return n !== null && Number.isInteger(n) ? n : null
}

function readLanguage(value: unknown): WorkLanguage {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : null
  if (text === 'cpp' || text === 'java') return text
  const n = readInt(value)
  if (n === 0) return 'cpp'
  return n === 1 ? 'java' : 'unknown'
}

function readTextList(value: unknown): string[] {
  const items = typeof value === 'string' ? value.split(/[,，]/) : value
  if (!Array.isArray(items)) return []
  return items
    .filter((item: unknown) => typeof item === 'string' || typeof item === 'number')
    .map((item) => String(item).trim())
    .filter(Boolean)
}

/** UpdateTime 可能是秒或毫秒，统一为毫秒。 */
function readTime(value: unknown): number | null {
  const n = readNumber(value)
  if (n === null || n <= 0) return null
  return n < 1e12 ? n * 1000 : n
}

function readUid(value: unknown): string {
  return typeof value === 'number' ? String(value) : readString(value).trim()
}

/** 宽松读取 work.mcscfg；不是 JSON 对象时返回 null。 */
export function parseWorkConfig(text: string): WorkConfig | null {
  const root = asObject(parseJsonc(text))
  if (!root) return null
  const type = readInt(field(root, 'Type')) ?? -1
  return {
    uid: readUid(field(root, 'UID')),
    name: readString(field(root, 'Name')).trim(),
    description: readString(field(root, 'Description')),
    type,
    typeName: TYPE_NAMES[type] ?? 'Unknown',
    language: readLanguage(field(root, 'Language')),
    customWorkDir: readString(field(root, 'CustomWorkDir')).trim(),
    versions: readTextList(field(root, 'Versions')),
    tags: readTextList(field(root, 'CustomTags')),
    updatedAt: readTime(field(root, 'UpdateTime'))
  }
}

/** 作品类型对应的项目类型；不能导入时给出原因。 */
export function mapWorkType(config: WorkConfig): WorkTypeMapping {
  if (config.language === 'java') return { unsupported: '不支持导入 Java 版作品' }
  const mapped = MAPPING.get(config.typeName)
  return mapped ? { ...mapped } : { unsupported: `无法识别的作品类型（${config.type}）` }
}
