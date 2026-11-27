/** 模板新建表单：命名空间的生成与校验、各类型包含的包、世界设置与提交内容（纯函数）。 */
import { isWorldType } from '@workbench/shared'
import { type CreateProjectInput, type ProjectType } from '../../../../../../shared/dto/projects'
import {
  blankWorldSettings,
  seedValid,
  toWorldSettings,
  type WorldSettingsForm
} from './world-settings'

export const NAME_MAX = 64
export const NAMESPACE_MAX = 32
const NAMESPACE = /^[a-z][a-z0-9_]{1,31}$/

export interface TemplateModel {
  name: string
  description: string
  type: ProjectType
  namespace: string
  /** 用户改过命名空间后，不再随名称变化。 */
  namespaceEdited: boolean
  includeBehavior: boolean
  includeResource: boolean
  initGit: boolean
  /** 世界类型（地图、联机大厅）的世界设置；其他类型不提交。 */
  world: WorldSettingsForm
}

interface Packs {
  readonly behavior: boolean
  readonly resource: boolean
  /** 由类型决定、不能修改。 */
  readonly locked: boolean
}

export const blankTemplate = (gitAvailable: boolean): TemplateModel => ({
  name: '',
  description: '',
  type: 'addon',
  namespace: '',
  namespaceEdited: false,
  includeBehavior: true,
  includeResource: true,
  initGit: gitAvailable,
  world: blankWorldSettings()
})

/** 由名称生成命名空间：只保留 ASCII 字母与数字，其余连续字符换成下划线；纯中文名称时用 my_addon，可以再改。 */
export function namespaceFrom(name: string): string {
  const derived = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^[^a-z]+/, '')
    .slice(0, NAMESPACE_MAX)
    .replace(/_+$/, '')
  return derived.length >= 2 ? derived : 'my_addon'
}

export const namespaceValid = (value: string): boolean => NAMESPACE.test(value)

/** 材质包只有资源包，地图固定包含两种包，附加包由用户选择。 */
export function packsOf(
  model: Pick<TemplateModel, 'type' | 'includeBehavior' | 'includeResource'>
): Packs {
  if (model.type === 'texture') return { behavior: false, resource: true, locked: true }
  if (isWorldType(model.type)) return { behavior: true, resource: true, locked: true }
  return { behavior: model.includeBehavior, resource: model.includeResource, locked: false }
}

export function templateValid(model: TemplateModel): boolean {
  const name = model.name.trim()
  const packs = packsOf(model)
  return (
    name.length > 0 &&
    name.length <= NAME_MAX &&
    namespaceValid(model.namespace) &&
    (packs.behavior || packs.resource) &&
    (!isWorldType(model.type) || seedValid(model.world.seed))
  )
}

export function toCreateInput(model: TemplateModel): CreateProjectInput {
  const packs = packsOf(model)
  return {
    name: model.name.trim(),
    description: model.description.trim(),
    type: model.type,
    namespace: model.namespace,
    includeBehavior: packs.behavior,
    includeResource: packs.resource,
    initGit: model.initGit,
    world: isWorldType(model.type) ? toWorldSettings(model.world) : null
  }
}
