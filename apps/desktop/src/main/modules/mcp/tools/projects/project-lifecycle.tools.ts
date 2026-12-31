/** 本地项目的生命周期、平台绑定与 Git 协作：新建、移除、删除、关联/解绑平台组件，以及 Git 初始化、提交与推送。 */
import { z } from 'zod'
import { mapOk, PROJECT_TYPES } from '@workbench/shared'
import { PROJECT_ID } from '@workbench/workspace-core'
import type { ProjectCard, ProjectDetail } from '../../../../../shared/dto/projects'
import { defineTool } from '../define'

const projectId = z
  .string()
  .regex(PROJECT_ID)
  .describe('项目 ID（26 位 ULID，由 projects_list 返回）')
const componentId = z
  .string()
  .regex(/^\d{1,32}$/)
  .describe('开发者平台组件 ID（纯数字）')
const worldSettings = z
  .object({
    gameType: z
      .union([z.literal(0), z.literal(1), z.literal(2)])
      .describe('0 生存、1 创造、2 冒险'),
    difficulty: z
      .union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)])
      .describe('0 和平、1 简单、2 普通、3 困难'),
    generator: z.union([z.literal(1), z.literal(2)]).describe('1 无限、2 超平坦'),
    seed: z
      .string()
      .regex(/^-?\d{1,20}$/)
      .nullable()
      .default(null)
      .describe('世界种子；null 为随机'),
    cheats: z.boolean().default(true).describe('允许作弊')
  })
  .strict()

const cardSummary = (p: ProjectCard) => ({
  id: p.id,
  name: p.name,
  type: p.type,
  version: p.version,
  path: p.path,
  packKinds: p.packKinds,
  git: p.git
})

const gitSummary = (d: ProjectDetail) => ({
  id: d.id,
  name: d.name,
  git: d.git,
  gitDetail: d.gitDetail
})

const bindingSummary = (d: ProjectDetail) => ({
  id: d.id,
  name: d.name,
  bindings: d.bindings
})

export const projectCreate = defineTool({
  name: 'project_create',
  group: 'projects',
  risk: 'write',
  title: '新建项目',
  description:
    '在资源库中新建一个本地项目（addon 附加包、map 地图、texture 材质、lobby 联机大厅等），按模板生成 manifest 与目录结构。世界类项目可提供 world 初始设置。',
  input: {
    name: z.string().trim().min(1).max(64).describe('项目名称'),
    description: z.string().max(500).default('').describe('项目简介'),
    type: z.enum(PROJECT_TYPES).describe('项目类型'),
    namespace: z
      .string()
      .regex(/^[a-z][a-z0-9_]{1,31}$/)
      .describe('命名空间（小写字母开头，仅含小写字母、数字与下划线）'),
    includeBehavior: z.boolean().default(true).describe('是否包含行为包'),
    includeResource: z.boolean().default(true).describe('是否包含资源包'),
    initGit: z.boolean().default(true).describe('是否同时初始化 Git 仓库'),
    world: worldSettings.nullable().default(null).describe('世界类项目的初始世界设置')
  },
  run: async (args, { call }) => mapOk(await call('projects:create', args), cardSummary)
})

export const projectRemove = defineTool({
  name: 'project_remove',
  group: 'projects',
  risk: 'write',
  title: '移除项目登记',
  description: '只从工作台移除该项目的登记记录，不删除磁盘上的任何文件。',
  input: { projectId },
  run: async ({ projectId: id }, { call }) => call('projects:remove', { id })
})

export const projectDelete = defineTool({
  name: 'project_delete',
  group: 'projects',
  risk: 'write',
  restricted: true,
  title: '删除项目',
  description:
    '把资源库内的项目目录移入系统回收站（外部项目不支持，需改用 project_remove）。confirmName 必须与项目名完全一致；有开发测试运行时需传 stopRunning=true 先停止测试。高风险操作，未开启“强制解禁权限”时不能设为允许。',
  input: {
    projectId,
    confirmName: z.string().min(1).max(64).describe('再次填写项目名称以确认删除'),
    stopRunning: z.boolean().default(false).describe('项目有运行中的测试时是否先停止测试')
  },
  run: async ({ projectId: id, confirmName, stopRunning }, { call }) =>
    call('projects:delete', { id, confirmName, stopRunning })
})

export const projectBind = defineTool({
  name: 'project_bind',
  group: 'projects',
  risk: 'write',
  title: '关联平台组件',
  description:
    '把本地项目与当前账号下的一个开发者平台组件建立关联；新建组件后首次推送得到的 planId 可一并传入以同步 UUID 映射。',
  input: {
    projectId,
    componentId,
    planId: z.uuid().nullable().default(null).describe('上传资源包时返回的 planId，可选')
  },
  run: async ({ projectId: id, componentId: cid, planId }, { call }) =>
    mapOk(await call('projects:bind', { id, componentId: cid, planId }), bindingSummary)
})

export const projectUnbind = defineTool({
  name: 'project_unbind',
  group: 'projects',
  risk: 'write',
  title: '解除平台组件关联',
  description: '解除本地项目与指定开发者平台组件的关联关系（不影响平台上的组件或本地代码）。',
  input: { projectId, componentId },
  run: async ({ projectId: id, componentId: cid }, { call }) =>
    mapOk(await call('projects:unbind', { id, componentId: cid }), bindingSummary)
})

export const projectGitInit = defineTool({
  name: 'project_git_init',
  group: 'projects',
  risk: 'write',
  title: '初始化 Git 仓库',
  description: '为尚未纳入 Git 管理的本地项目初始化 Git 仓库。',
  input: { projectId },
  run: async ({ projectId: id }, { call }) =>
    mapOk(await call('projects:git-init', { id }), gitSummary)
})

export const projectGitCommit = defineTool({
  name: 'project_git_commit',
  group: 'projects',
  risk: 'write',
  title: 'Git 提交改动',
  description: '暂存并提交项目仓库中的全部改动。提交前建议先用 project_detail 检查未提交文件列表。',
  input: {
    projectId,
    message: z.string().trim().min(1).max(500).describe('提交说明')
  },
  run: async ({ projectId: id, message }, { call }) =>
    mapOk(await call('projects:git-commit', { id, message }), gitSummary)
})

export const projectGitPush = defineTool({
  name: 'project_git_push',
  group: 'projects',
  risk: 'write',
  restricted: true,
  title: 'Git 推送远端',
  description:
    '把项目仓库的当前分支推送到 origin 远端。高风险操作，未开启“强制解禁权限”时不能设为允许。',
  input: { projectId },
  run: async ({ projectId: id }, { call }) =>
    mapOk(await call('projects:git-push', { id }), gitSummary)
})
