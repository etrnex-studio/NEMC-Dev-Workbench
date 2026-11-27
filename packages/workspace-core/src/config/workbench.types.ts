/** .mcwb/workbench.json 的数据模型，字段说明见 docs/architecture/project-model.md §3。 */

import type { PackKind, ProjectType } from '@workbench/shared'

export type { PackKind, ProjectType } from '@workbench/shared'
export type CreationMethod = 'template' | 'register' | 'mcstudio' | 'clone' | 'archive' | 'platform'

export { isWorldType, PROJECT_TYPES } from '@workbench/shared'
export type { WorldType } from '@workbench/shared'
export const PACK_KINDS: readonly PackKind[] = ['behavior', 'resource']
export const CREATION_METHODS: readonly CreationMethod[] = [
  'template',
  'register',
  'mcstudio',
  'clone',
  'archive',
  'platform'
]

export interface WorkbenchPack {
  /** 相对项目根、使用正斜杠的路径；包就在项目根时为 `.`。 */
  path: string
  kind: PackKind
}

export interface WorkbenchCreatedWith {
  method: CreationMethod
  template?: string
  /** 来源标识，例如 `mcstudio:<UID>`，只用于追溯。 */
  source?: string
  /** 创建时的工作台版本。 */
  workbench: string
}

/** 平台账号只保存加盐摘要，见 docs/architecture/project-model.md §6。 */
export interface WorkbenchOwner {
  name: string
  accountKey: string
  salt: string
}

export interface WorkbenchBinding {
  channel: 'pe'
  componentId: string
  accountKey: string
  /** 推送到这个组件时 manifest UUID 的改写表（原 UUID → 新 UUID），第一次推送时生成，之后沿用。 */
  uuids: Record<string, string>
  /** 组件直接使用源码中的 UUID（项目是从这个组件下载来的），推送时不改写。 */
  keepUuids: boolean
}

/** 项目之间的关联，以对方 .mcwb 中的项目 ID 为准；name 与 repo 用于对方不在本机时显示与获取。 */
export interface WorkbenchRelation {
  type: 'depends'
  project: string
  name: string
  /** 对方仓库的 https 地址；不知道时省略。 */
  repo?: string
}

/** 封面：包图标、.mcwb/images 中的图片，或预设渐变的序号。 */
export type WorkbenchCover =
  { source: 'pack' } | { source: 'image'; file: string } | { source: 'gradient'; preset: number }

export interface WorkbenchAppearance {
  /** 没有时：有包图标用包图标，否则按项目 ID 选一套渐变。 */
  cover?: WorkbenchCover
  /** .mcwb/images 中的背景图文件名；没有时用封面效果。 */
  background?: string
}

export interface WorkbenchPublish {
  /** 推送时为每个组件使用各自的一套 UUID（只改打包出的副本）。 */
  uuidPerComponent: boolean
  /** 确定推送的 UUID 设置时源码中的全部 UUID（排序）；与当前不同说明在工作台外改过。没有时不比较。 */
  sourceUuids?: string[]
  /** 源码 UUID 变了，各绑定的推送 UUID 设置已重置，还没有重新选择。 */
  uuidsReset?: boolean
}

export interface WorkbenchFile {
  version: 1
  /** 项目 ID（ULID），只在工作台内部使用。 */
  id: string
  name: string
  description: string
  type: ProjectType
  packs: WorkbenchPack[]
  tags: string[]
  createdWith: WorkbenchCreatedWith
  owner?: WorkbenchOwner
  bindings: WorkbenchBinding[]
  relations: WorkbenchRelation[]
  appearance: WorkbenchAppearance
  publish: WorkbenchPublish
}
