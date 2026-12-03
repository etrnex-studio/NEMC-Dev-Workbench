import { clampText, cleanTags, WORKBENCH_LIMITS } from '../config/workbench-limits'
import { workbenchDefaults } from '../config/workbench'
import type { ProjectType, WorkbenchFile, WorkbenchPack } from '../config/workbench.types'
import type { WorkCandidate } from '../mcstudio/scan'
import type { BedrockProject } from '../project/structure'

export interface WorkbenchBuildContext {
  /** 新的项目 ID（ULID）。 */
  readonly id: string
  readonly workbenchVersion: string
  /** 导入时改选的类型；不给时按识别结果。 */
  readonly type?: ProjectType
}

export interface RegistrationContext extends WorkbenchBuildContext {
  readonly name: string
}

/** 生成 workbench.json 所需的最小项目结构摘要。 */
export interface ProjectSummary {
  readonly type: ProjectType | null
  readonly packs: readonly { readonly path: string; readonly kind: WorkbenchPack['kind'] }[]
  readonly markers?: BedrockProject['markers']
}

const UNNAMED = '未命名项目'

function projectName(raw: string): string {
  return clampText(raw.trim(), WORKBENCH_LIMITS.name).trim() || UNNAMED
}

function packsOf(source: ProjectSummary): WorkbenchPack[] {
  return source.packs
    .slice(0, WORKBENCH_LIMITS.packs)
    .map((pack) => ({ path: pack.path, kind: pack.kind }))
}

/** 由 MC Studio 作品生成 workbench.json；UID 只记在 createdWith.source 中。 */
export function workbenchFromMcStudio(
  candidate: WorkCandidate,
  source: ProjectSummary | BedrockProject,
  context: WorkbenchBuildContext
): WorkbenchFile {
  const { config, mapped } = candidate
  const type = context.type ?? ('type' in mapped ? mapped.type : (source.type ?? 'addon'))
  return {
    version: 1,
    id: context.id,
    name: projectName(config.name),
    description: clampText(config.description, WORKBENCH_LIMITS.description),
    type,
    packs: packsOf(source),
    tags: cleanTags(config.tags),
    createdWith: {
      method: 'mcstudio',
      source: `mcstudio:${config.uid}`,
      workbench: context.workbenchVersion
    },
    bindings: [],
    ...workbenchDefaults()
  }
}

/** 登记外部目录或导入项目时写入的 workbench.json；若目录含 MC Studio 配置则保留其元数据与来源追溯。 */
export function workbenchForRegistration(
  source: ProjectSummary | BedrockProject,
  context: RegistrationContext
): WorkbenchFile {
  const type = context.type ?? source.type ?? 'addon'
  const mcs = source.markers?.mcstudio ?? null
  return {
    version: 1,
    id: context.id,
    name: projectName(context.name),
    description: mcs ? clampText(mcs.description, WORKBENCH_LIMITS.description) : '',
    type,
    packs: packsOf(source),
    tags: mcs ? cleanTags(mcs.tags) : [],
    createdWith: mcs
      ? {
          method: 'mcstudio',
          ...(mcs.uid ? { source: `mcstudio:${mcs.uid}` } : {}),
          workbench: context.workbenchVersion
        }
      : { method: 'register', workbench: context.workbenchVersion },
    bindings: [],
    ...workbenchDefaults()
  }
}
