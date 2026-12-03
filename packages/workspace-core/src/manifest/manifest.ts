import { asObject, readNumber, readObjects, readString, readVersion } from './json-read'
import { parseJsonc } from './jsonc'

export interface ManifestHeader {
  name: string
  description: string
  uuid: string
  version: number[]
  /** min_engine_version；没有时为空数组。 */
  minEngineVersion: number[]
}

export interface ManifestModule {
  type: string
  uuid: string
  version: number[]
}

/** 只收录以 UUID 声明的依赖；脚本模块依赖（module_name）不在此列。 */
export interface ManifestDependency {
  uuid: string
  version: number[]
}

export interface Manifest {
  formatVersion: number | null
  header: ManifestHeader
  modules: ManifestModule[]
  dependencies: ManifestDependency[]
}

export type ManifestPackKind = 'behavior' | 'resource' | 'world' | 'skin' | 'unknown'

const KIND_BY_MODULE = new Map<string, ManifestPackKind>([
  ['data', 'behavior'],
  ['script', 'behavior'],
  ['client_data', 'behavior'],
  ['javascript', 'behavior'],
  ['resources', 'resource'],
  ['world_template', 'world'],
  ['skin_pack', 'skin']
])

/** 一个包声明了多种模块时按此顺序取类型。 */
const KIND_PRIORITY: readonly ManifestPackKind[] = ['world', 'skin', 'behavior', 'resource']

const readUuid = (value: unknown): string => readString(value).trim().toLowerCase()

/** 宽松读取 manifest.json：缺失或类型不符的字段取默认值；不是 JSON 对象时返回 null。 */
export function readManifest(text: string): Manifest | null {
  const root = asObject(parseJsonc(text))
  if (!root) return null
  const header = asObject(root['header']) ?? {}
  return {
    formatVersion: readNumber(root['format_version']),
    header: {
      name: readString(header['name']),
      description: readString(header['description']),
      uuid: readUuid(header['uuid']),
      version: readVersion(header['version']),
      minEngineVersion: readVersion(header['min_engine_version'])
    },
    modules: readObjects(root['modules']).map((m) => ({
      type: readString(m['type']),
      uuid: readUuid(m['uuid']),
      version: readVersion(m['version'])
    })),
    dependencies: readObjects(root['dependencies'])
      .filter((d) => typeof d['uuid'] === 'string')
      .map((d) => ({ uuid: readUuid(d['uuid']), version: readVersion(d['version']) }))
  }
}

/** 区分基岩版 manifest 与目录里的其他 manifest.json（例如 Web/构建产物清单）。 */
export type ManifestClassification =
  | { readonly kind: 'bedrock'; readonly manifest: Manifest }
  | { readonly kind: 'other' }
  | { readonly kind: 'invalid' }

/** 判定一份 manifest.json 是否为基岩版包清单（含 header 与模块 type，或正整数 format_version 与 uuid）；其余普通 JSON 归为 other。 */
export function classifyManifest(text: string): ManifestClassification {
  const root = asObject(parseJsonc(text))
  if (!root) return { kind: 'invalid' }
  const rawHeader = asObject(root['header'])
  if (!rawHeader) return { kind: 'other' }
  const manifest = readManifest(text)
  if (!manifest) return { kind: 'invalid' }
  const hasTypedModule = manifest.modules.some((m) => m.type.trim().length > 0)
  const hasVersionAndUuid =
    manifest.formatVersion !== null &&
    Number.isInteger(manifest.formatVersion) &&
    manifest.formatVersion > 0 &&
    manifest.header.uuid.length > 0
  if (!hasTypedModule && !hasVersionAndUuid) return { kind: 'other' }
  return { kind: 'bedrock', manifest }
}

/** 按 modules[].type 判断包的类型，不看目录名。 */
export function packKind(manifest: Manifest): ManifestPackKind {
  const kinds = new Set(manifest.modules.map((m) => KIND_BY_MODULE.get(m.type.toLowerCase())))
  return KIND_PRIORITY.find((kind) => kinds.has(kind)) ?? 'unknown'
}
