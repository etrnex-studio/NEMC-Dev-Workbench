/**
 * 世界与包的服务操作：改世界、创建世界、世界图标、包列表条目，添加与移除包、同步包列表、重新生成包的 UUID。
 * 成功后返回最新的详情。
 */
import { isOk, ok, type PackKind, type Result } from '@workbench/shared'
import type {
  ProjectDetail,
  UuidPlanView,
  WorldChange,
  WorldSettingsInput
} from '../../../../shared/dto/projects'
import type { Core } from '../projects.core'
import { addPack, removePack, syncLists } from './projects.packs'
import { applyRegenerate, planRegenerate } from '../packaging/projects.uuid-plan'
import { createWorld, removeListEntry, setWorldIcon, updateWorld } from './projects.world-edit'

export interface WorldOps {
  updateWorld(id: string, change: WorldChange): Promise<Result<ProjectDetail>>
  createWorld(id: string, settings: WorldSettingsInput): Promise<Result<ProjectDetail>>
  setWorldIcon(id: string, source: 'file' | 'cover'): Promise<Result<ProjectDetail>>
  removeListEntry(id: string, kind: PackKind, uuid: string): Promise<Result<ProjectDetail>>
  addPack(
    id: string,
    input: { kind: PackKind; name: string; folder: string }
  ): Promise<Result<ProjectDetail>>
  removePack(id: string, path: string): Promise<Result<ProjectDetail>>
  syncPackLists(id: string): Promise<Result<ProjectDetail>>
  /** 重新生成包的 UUID 之前的预览（只读）。 */
  planUuids(id: string, path: string): Promise<Result<UuidPlanView>>
  /** 重新生成包的 UUID；others 为确认一起改写依赖的其他项目。 */
  regenerateUuids(
    id: string,
    path: string,
    others: readonly string[]
  ): Promise<Result<ProjectDetail>>
}

function uuidOps(core: Core): Pick<WorldOps, 'planUuids' | 'regenerateUuids'> {
  return {
    planUuids: (id, path) =>
      core.withIndex(async (index) => {
        const project = await core.usable(index, id)
        if (!isOk(project)) return project
        const plan = await planRegenerate(project.value, await core.graph(index), path)
        return isOk(plan) ? ok(plan.value.view) : plan
      }),
    regenerateUuids: (id, path, others) =>
      core.mutate(id, async (p, index) => {
        const plan = await planRegenerate(p, await core.graph(index), path)
        if (!isOk(plan)) return plan
        const done = await applyRegenerate(index, p, { plan: plan.value, confirmed: others })
        if (!isOk(done)) return done
        core.deps.logger.info('projects', `已重新生成包的 UUID（改写 ${done.value.files} 个文件）`)
        return ok(null)
      })
  }
}

export function worldOps(core: Core): WorldOps {
  const { deps } = core
  return {
    updateWorld: (id, change) => core.mutate(id, (p) => updateWorld(p, change)),
    createWorld: (id, settings) => core.mutate(id, (p) => createWorld(p, settings)),
    setWorldIcon: (id, source) => core.mutate(id, (p) => setWorldIcon(p, source, deps)),
    removeListEntry: (id, kind, uuid) => core.mutate(id, (p) => removeListEntry(p, { kind, uuid })),
    addPack: (id, input) => core.mutate(id, (p) => addPack(p, input)),
    removePack: (id, path) =>
      core.mutate(id, (p) =>
        removePack(p, path, {
          trash: deps.trash,
          hasRunning: (projectId) => deps.testing?.hasRunning(projectId) ?? false
        })
      ),
    syncPackLists: (id) => core.mutate(id, (p) => syncLists(p, p.workbench?.packs ?? [])),
    ...uuidOps(core)
  }
}
