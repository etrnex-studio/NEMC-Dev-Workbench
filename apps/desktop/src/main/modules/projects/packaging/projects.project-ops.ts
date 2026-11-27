/** 项目的外观、前置关系、导出与推送相关的服务操作；都以项目 ID 指定，成功后返回最新的详情。 */
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type {
  AppearanceChange,
  ExportFormat,
  PlatformDraftView,
  ProjectDetail,
  ProjectInfoChange,
  ProjectPacksChange
} from '../../../../shared/dto/projects'
import { changeAppearance } from '../info/projects.appearance'
import type { Core } from '../projects.core'
import { rescanPacks, updateInfo, updatePacks } from '../info/projects.info'
import type { IndexAccess } from '../projects.index'
import {
  exportProject,
  manifestsOf,
  packageForPush,
  packageForReview,
  type ReviewPackageInfo
} from './projects.package'
import { ownedBy } from './projects.owner'
import { setBindingUuids, setUuidPerComponent } from './projects.platform'
import { prerequisiteClosure, projectRelations } from '../relations/projects.relations'
import { addPrerequisite, removePrerequisite } from '../relations/projects.relations-edit'
import type { LoadedProject } from '../projects.view'

export interface ProjectOps {
  appearance(id: string, change: AppearanceChange): Promise<Result<ProjectDetail>>
  updateInfo(id: string, change: ProjectInfoChange): Promise<Result<ProjectDetail>>
  updatePacks(id: string, change: ProjectPacksChange): Promise<Result<ProjectDetail>>
  /** 重新识别包并更新 .mcwb 的包列表。 */
  rescanPacks(id: string): Promise<Result<ProjectDetail>>
  addPrerequisite(id: string, target: string): Promise<Result<ProjectDetail>>
  removePrerequisite(id: string, target: string): Promise<Result<ProjectDetail>>
  exportProject(id: string, format: ExportFormat): Promise<Result<{ path: string; bytes: number }>>
  platformDraft(id: string): Promise<Result<PlatformDraftView>>
  setUuidPerComponent(id: string, enabled: boolean): Promise<Result<ProjectDetail>>
  setBindingUuids(
    id: string,
    componentId: string,
    mode: 'source' | 'mapped'
  ): Promise<Result<ProjectDetail>>
  /** 不经 IPC：推送前打包到资源库的 tmp/；新建组件时 planId 用于关联时写入 UUID 设置。 */
  packageForPush(
    id: string,
    componentId: string | null
  ): Promise<Result<{ file: string; fileName: string; planId: string | null }>>
  /** 不经 IPC：模拟审查按推送的方式打包到 target（不改写 UUID）。 */
  packageForReview(
    id: string,
    target: string,
    signal?: AbortSignal
  ): Promise<Result<ReviewPackageInfo>>
}

/** 项目与它的前置关系（全部项目的关系图）。 */
async function withGraph(core: Core, index: IndexAccess) {
  return projectRelations(await core.graph(index))
}

function relationOps(core: Core): Pick<ProjectOps, 'addPrerequisite' | 'removePrerequisite'> {
  return {
    addPrerequisite: (id, target) =>
      core.mutate(id, async (project, index) => {
        const other = await core.usable(index, target)
        if (!isOk(other)) return other
        const graph = await withGraph(core, index)
        return addPrerequisite(project, other.value, graph.relations)
      }),
    removePrerequisite: (id, target) =>
      core.mutate(id, async (project, index) => {
        const other = await core.loaded(index, target)
        return removePrerequisite(project, target, isOk(other) ? other.value : null)
      })
  }
}

type SettingOps =
  | 'appearance'
  | 'updateInfo'
  | 'updatePacks'
  | 'rescanPacks'
  | 'setUuidPerComponent'
  | 'setBindingUuids'

function settingOps(core: Core): Pick<ProjectOps, SettingOps> {
  return {
    appearance: (id, change) =>
      core.mutate(id, async (p) => {
        if (!p.workbench) return fail('invalid', '项目标记不可用', { code: 'project_broken' })
        const input = {
          dir: p.dir,
          workbench: p.workbench,
          hasPackIcon: p.card.appearance.hasPackIcon
        }
        return changeAppearance(input, change, core.deps)
      }),
    updateInfo: (id, change) => core.mutate(id, (p, index) => updateInfo(p, index, change)),
    updatePacks: (id, change) => core.mutate(id, (p) => updatePacks(p, change)),
    rescanPacks: (id) => core.mutate(id, (p) => rescanPacks(p)),
    setUuidPerComponent: (id, enabled) => core.mutate(id, (p) => setUuidPerComponent(p, enabled)),
    setBindingUuids: (id, componentId, mode) =>
      core.mutate(id, async (p) =>
        setBindingUuids(p, { componentId, mode, manifests: await manifestsOf(p) })
      )
  }
}

/** 推送已关联的组件前确认关联属于当前账号：切换账号后不能用新账号推送旧账号的组件。 */
function checkBindingOwner(
  project: LoadedProject,
  componentId: string | null,
  platformKey: string | null
): Result<null> {
  const file = project.workbench
  const binding = file?.bindings.find((b) => b.componentId === componentId)
  if (!file || !binding || ownedBy(file.owner, binding.accountKey, platformKey)) return ok(null)
  return fail('invalid', '这个组件不属于当前账号', { code: 'binding_not_mine' })
}

type PackageOps = 'exportProject' | 'platformDraft' | 'packageForPush' | 'packageForReview'

function packageOps(core: Core): Pick<ProjectOps, PackageOps> {
  return {
    exportProject: (id, format) =>
      core.withIndex(async (index) => {
        const project = await core.usable(index, id)
        return isOk(project) ? exportProject(core.deps, project.value, format) : project
      }),
    platformDraft: (id) =>
      core.withIndex(async (index) => {
        const project = await core.usable(index, id)
        if (!isOk(project)) return project
        const { card } = project.value
        return ok({
          name: card.name,
          description: card.description,
          type: card.type,
          coverUrl: card.iconUrl
        })
      }),
    // 推送打包会写入标记（UUID 快照与改写表），与修改项目的操作排在同一队列
    packageForPush: (id, componentId) =>
      core.serial(id, () =>
        core.withIndex(async (index) => {
          const project = await core.usable(index, id)
          const paths = await core.deps.library.paths()
          if (!isOk(project)) return project
          if (!isOk(paths)) return paths
          const platformKey = (await core.deps.identity())?.platformKey ?? null
          const owned = checkBindingOwner(project.value, componentId, platformKey)
          if (!isOk(owned)) return owned
          const graph = await withGraph(core, index)
          const peers: LoadedProject[] = []
          for (const peerId of prerequisiteClosure(id, graph.relations)) {
            const peer = await core.loaded(index, peerId)
            if (isOk(peer)) peers.push(peer.value)
          }
          const built = await packageForPush(project.value, componentId, {
            tmp: paths.value.tmp,
            peers
          })
          if (!isOk(built)) return built
          const { plan, ...rest } = built.value
          return ok({ ...rest, planId: plan ? core.pushPlans.put(plan, platformKey) : null })
        })
      ),
    packageForReview: (id, target, signal) =>
      core.withIndex(async (index) => {
        const project = await core.usable(index, id)
        return isOk(project) ? packageForReview(project.value, target, signal) : project
      })
  }
}

export function projectOps(core: Core): ProjectOps {
  return { ...relationOps(core), ...settingOps(core), ...packageOps(core) }
}
