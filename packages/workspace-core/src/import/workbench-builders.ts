import { clampText, cleanTags, WORKBENCH_LIMITS } from '../config/workbench-limits'
import { workbenchDefaults } from '../config/workbench'
import type { ProjectType, WorkbenchFile, WorkbenchPack } from '../config/workbench.types'
import type { WorkCandidate } from '../mcstudio/scan'
import type { Detection } from '../project/detect'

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

const UNNAMED = '未命名项目'

function projectName(raw: string): string {
  return clampText(raw.trim(), WORKBENCH_LIMITS.name).trim() || UNNAMED
}

function packsOf(detection: Detection): WorkbenchPack[] {
  return detection.packs
    .slice(0, WORKBENCH_LIMITS.packs)
    .map((pack) => ({ path: pack.path, kind: pack.kind }))
}

/** 由 MC Studio 作品生成 workbench.json；UID 只记在 createdWith.source 中。 */
export function workbenchFromMcStudio(
  candidate: WorkCandidate,
  detection: Detection,
  context: WorkbenchBuildContext
): WorkbenchFile {
  const { config, mapped } = candidate
  return {
    version: 1,
    id: context.id,
    name: projectName(config.name),
    description: clampText(config.description, WORKBENCH_LIMITS.description),
    type: context.type ?? ('type' in mapped ? mapped.type : (detection.type ?? 'addon')),
    packs: packsOf(detection),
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

/** 登记外部目录时写入的 workbench.json。 */
export function workbenchForRegistration(
  detection: Detection,
  context: RegistrationContext
): WorkbenchFile {
  return {
    version: 1,
    id: context.id,
    name: projectName(context.name),
    description: '',
    type: context.type ?? detection.type ?? 'addon',
    packs: packsOf(detection),
    tags: [],
    createdWith: { method: 'register', workbench: context.workbenchVersion },
    bindings: [],
    ...workbenchDefaults()
  }
}
