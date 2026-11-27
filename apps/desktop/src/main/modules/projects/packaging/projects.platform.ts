/** 与平台组件相关的项目设置：推送时的 UUID 方式、待关联的新组件的 UUID 设置。 */
import { randomUUID } from 'node:crypto'
import {
  planUuidMap,
  sourceUuidsOf,
  type Manifest,
  type WorkbenchFile
} from '@workbench/workspace-core'
import { fail, ok, type Result, isOk } from '@workbench/shared'
import { writeMarker } from '../projects.marker'
import type { PushPlan } from './projects.package'
import { recordSourceUuids } from './projects.push-uuids'
import type { LoadedProject } from '../projects.view'

const PLAN_TTL_MS = 60 * 60_000

/**
 * 新建组件的 UUID 设置先放在内存里，保存成功、关联到项目时再写入 .mcwb。
 * owner 为打包时当前账号的平台键：关联时账号已切换就拒绝，避免把组件关联到另一个账号名下。
 */
export function createPushPlans() {
  const plans = new Map<string, { plan: PushPlan; owner: string | null; at: number }>()
  return {
    put(plan: PushPlan, owner: string | null): string {
      const now = Date.now()
      for (const [key, value] of plans) if (now - value.at > PLAN_TTL_MS) plans.delete(key)
      const id = randomUUID()
      plans.set(id, { plan, owner, at: now })
      return id
    },
    take(id: string, projectId: string, owner: string | null): Result<PushPlan | null> {
      const found = plans.get(id)
      plans.delete(id)
      if (!found || found.plan.projectId !== projectId) return ok(null)
      if (found.owner !== owner) {
        return fail('invalid', '推送后切换了账号，组件没有关联到项目', {
          code: 'plan_account_changed'
        })
      }
      return ok(found.plan)
    }
  }
}

const usable = (project: LoadedProject): Result<WorkbenchFile> =>
  project.workbench
    ? ok(project.workbench)
    : fail('invalid', '项目目录或标记不可用，请先处理', { code: 'project_broken' })

export async function setUuidPerComponent(
  project: LoadedProject,
  enabled: boolean
): Promise<Result<null>> {
  const file = usable(project)
  if (!isOk(file)) return file
  const publish = { ...file.value.publish, uuidPerComponent: enabled }
  await writeMarker(project.dir, { ...file.value, publish })
  return ok(null)
}

/** 第一次推送前选择：沿用源码 UUID，或为这个组件生成自己的一套（立即写入 .mcwb，并记下源码 UUID 的快照）。 */
export async function setBindingUuids(
  project: LoadedProject,
  input: { componentId: string; mode: 'source' | 'mapped'; manifests: readonly Manifest[] }
): Promise<Result<null>> {
  const file = usable(project)
  if (!isOk(file)) return file
  const binding = file.value.bindings.find((b) => b.componentId === input.componentId)
  if (!binding) return fail('invalid', '这个组件没有关联到项目', { code: 'not_bound' })
  // 两个组件用同一套 UUID 会在平台上冲突，只能有一个沿用源码 UUID
  const keeper = file.value.bindings.find((b) => b !== binding && b.keepUuids)
  if (input.mode === 'source' && keeper) {
    return fail('invalid', '已有另一个组件沿用源码 UUID', {
      code: 'source_uuids_taken',
      params: { componentId: keeper.componentId }
    })
  }
  const next =
    input.mode === 'source'
      ? { ...binding, keepUuids: true, uuids: {} }
      : { ...binding, keepUuids: false, uuids: planUuidMap(input.manifests, binding.uuids).map }
  const bindings = file.value.bindings.map((b) => (b === binding ? next : b))
  const source = sourceUuidsOf(input.manifests)
  await writeMarker(project.dir, recordSourceUuids({ ...file.value, bindings }, source))
  return ok(null)
}
