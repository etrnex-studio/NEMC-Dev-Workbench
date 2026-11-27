/** 一个空白包的文件：manifest、类型目录的占位文件与语言文件。模板新建与“添加包”共用。 */
import type { PackKind } from '@workbench/shared'
import type { ManifestDependency } from '../manifest/manifest'

export interface TemplateFile {
  /** 相对项目根、使用正斜杠的路径。 */
  path: string
  content: string | Uint8Array
}

export interface PackSpec {
  /** 相对项目根的包目录。 */
  readonly dir: string
  readonly kind: PackKind
  readonly name: string
  readonly description: string
  readonly headerUuid: string
  readonly moduleUuid: string
  readonly dependencies: readonly ManifestDependency[]
}

export const PACK_VERSION = [1, 0, 0]
const MIN_ENGINE_VERSION = [1, 18, 0]
const LANGUAGES = ['zh_CN', 'en_US']

// 平台按文件夹名识别包的类型（行为包 entities/，资源包 textures/），空目录也要有；
// Git 不跟踪空目录，所以放一个占位文件，打包时跳过它
const TYPE_DIRS: Readonly<Record<PackKind, string>> = { behavior: 'entities', resource: 'textures' }
const MODULE_TYPES: Readonly<Record<PackKind, string>> = { behavior: 'data', resource: 'resources' }
export const PLACEHOLDER = '.gitkeep'

// 只把多行的纯数字数组收成一行；字符串经 JSON.stringify 后不含真实换行，不会被误改
const NUMBER_ARRAY = /\[\n\s*(-?\d+(?:,\n\s*-?\d+)*)\n\s*\]/g

function formatJson(value: unknown): string {
  const text = JSON.stringify(value, null, 2).replace(
    NUMBER_ARRAY,
    (_, items: string) => `[${items.split(/,\s*/).join(', ')}]`
  )
  return `${text}\n`
}

/** lang 文件按行解析，值里的换行改为空格。 */
function langFile(name: string, description: string): string {
  const line = (value: string): string => value.replace(/[\r\n]+/g, ' ')
  return `pack.name=${line(name)}\npack.description=${line(description)}\n`
}

export function packFiles(spec: PackSpec): TemplateFile[] {
  const manifest = {
    format_version: 2,
    header: {
      name: spec.name,
      description: spec.description,
      uuid: spec.headerUuid,
      version: PACK_VERSION,
      min_engine_version: MIN_ENGINE_VERSION
    },
    modules: [{ type: MODULE_TYPES[spec.kind], uuid: spec.moduleUuid, version: PACK_VERSION }],
    ...(spec.dependencies.length ? { dependencies: spec.dependencies } : {})
  }
  const lang = langFile(spec.name, spec.description)
  return [
    { path: `${spec.dir}/manifest.json`, content: formatJson(manifest) },
    { path: `${spec.dir}/${TYPE_DIRS[spec.kind]}/${PLACEHOLDER}`, content: '' },
    { path: `${spec.dir}/texts/languages.json`, content: formatJson(LANGUAGES) },
    ...LANGUAGES.map((code) => ({ path: `${spec.dir}/texts/${code}.lang`, content: lang }))
  ]
}
