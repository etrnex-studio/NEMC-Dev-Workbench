import {
  fail,
  isWorldType,
  ok,
  PROJECT_KINDS,
  type Failure,
  type PackKind,
  type ProjectType,
  type Result
} from '@workbench/shared'
import { textLength, WORKBENCH_LIMITS } from '../config/workbench-limits'
import type { WorkbenchPack } from '../config/workbench.types'
import type { ManifestDependency } from '../manifest/manifest'
import type { OwnPack } from '../packs/pack-lists'
import { randomSeed } from '../world/level-dat'
import { PACK_VERSION, packFiles, type TemplateFile } from './pack-files'
import { packListFiles, worldFiles, type WorldOptions } from './world-files'

export interface TemplateOptions {
  type: ProjectType
  name: string
  description: string
  /** 模板中标识符的前缀，小写字母、数字与下划线。 */
  namespace: string
  /** 只对附加包生效：地图与联机大厅总是包含两种包，材质包只有资源包。 */
  includeBehavior: boolean
  includeResource: boolean
  uuid: () => string
  /** 前置依赖，写入行为包（没有行为包时写入资源包）的 manifest。 */
  dependencies?: ManifestDependency[]
  /** 世界类项目的世界设置；不给时用创造模式、普通难度、无限世界与随机种子。 */
  world?: WorldOptions
  /** 当前时间（秒），写进新世界的“上次游玩”。 */
  now?: number
}

export type { TemplateFile } from './pack-files'

export interface RenderedTemplate {
  files: TemplateFile[]
  packs: WorkbenchPack[]
}

const NAMESPACE = /^[a-z0-9_]{1,32}$/
const GITIGNORE = [
  'builds/',
  '*.mcaddon',
  '*.mcpack',
  '*.mcworld',
  '.DS_Store',
  'Thumbs.db',
  '',
  '# MC Studio 编辑器残留',
  '.mcs/',
  '.unSaveMark',
  'edit.log',
  'studio.json',
  'work.mcscfg',
  ''
].join('\n')

function invalid(message: string, code: string): Failure {
  return fail('invalid', message, { code })
}

function validate(options: TemplateOptions): Failure | null {
  const name = options.name.trim()
  if (!name) return invalid('项目名称不能为空', 'template_name')
  if (textLength(name) > WORKBENCH_LIMITS.name) {
    return invalid(`项目名称不能超过 ${WORKBENCH_LIMITS.name} 个字符`, 'template_name')
  }
  if (textLength(options.description) > WORKBENCH_LIMITS.description) {
    return invalid(`简介不能超过 ${WORKBENCH_LIMITS.description} 个字符`, 'template_description')
  }
  if (!NAMESPACE.test(options.namespace) || options.namespace === 'minecraft') {
    return invalid(
      '命名空间只能使用小写字母、数字与下划线，且不能是 minecraft',
      'template_namespace'
    )
  }
  if (options.type === 'addon' && !options.includeBehavior && !options.includeResource) {
    return invalid('附加包至少要包含行为包或资源包之一', 'template_packs')
  }
  return null
}

function includedPacks(options: TemplateOptions): { behavior: boolean; resource: boolean } {
  const kinds = PROJECT_KINDS[options.type].packKinds
  if (options.type !== 'addon') {
    return { behavior: kinds.includes('behavior'), resource: kinds.includes('resource') }
  }
  return { behavior: options.includeBehavior, resource: options.includeResource }
}

/** 包的位置：世界类在世界的容器里（behavior_packs/<命名空间>_bp），其余在项目根。 */
function packDirs(options: TemplateOptions): Readonly<Record<PackKind, string>> {
  if (!isWorldType(options.type)) return { behavior: 'behavior_pack', resource: 'resource_pack' }
  const ns = options.namespace
  return { behavior: `behavior_packs/${ns}_bp`, resource: `resource_packs/${ns}_rp` }
}

const DEFAULT_WORLD = { gameType: 1, difficulty: 2, generator: 1, cheats: true } as const

/** 生成空白模板的文件列表（不写盘）与 workbench.json 的 packs。 */
export function renderTemplate(options: TemplateOptions): Result<RenderedTemplate> {
  const problem = validate(options)
  if (problem) return problem
  const include = includedPacks(options)
  const name = options.name.trim()
  const dirs = packDirs(options)
  const extra = (options.dependencies ?? []).map((d) => ({ uuid: d.uuid, version: [...d.version] }))
  const rpUuid = include.resource ? options.uuid() : null
  const files: TemplateFile[] = [{ path: '.gitignore', content: GITIGNORE }]
  const packs: WorkbenchPack[] = []
  const own: OwnPack[] = []
  const add = (kind: PackKind, headerUuid: string, dependencies: ManifestDependency[]) => {
    const spec = { dir: dirs[kind], kind, name, description: options.description, headerUuid }
    files.push(...packFiles({ ...spec, moduleUuid: options.uuid(), dependencies }))
    packs.push({ path: spec.dir, kind })
    own.push({ kind, uuid: headerUuid, version: PACK_VERSION })
  }
  if (include.behavior) {
    const linked = rpUuid ? [{ uuid: rpUuid, version: [...PACK_VERSION] }] : []
    add('behavior', options.uuid(), [...linked, ...extra])
  }
  if (rpUuid) add('resource', rpUuid, include.behavior ? [] : extra)
  if (isWorldType(options.type)) {
    const world = options.world ?? { ...DEFAULT_WORLD, seed: randomSeed() }
    files.push(...worldFiles(name, { ...world, now: options.now ?? Math.floor(Date.now() / 1000) }))
  }
  files.push(...packListFiles(own))
  return ok({ files, packs })
}
