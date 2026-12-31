/** 项目：列出工作台登记的本地项目、查看详情（包、依赖、Git、平台绑定），增删前置项目。 */
import { z } from 'zod'
import { mapOk, PROJECT_TYPES } from '@workbench/shared'
import { PROJECT_ID } from '@workbench/workspace-core'
import type {
  ProjectCard,
  ProjectDetail,
  ProjectsOverview
} from '../../../../../shared/dto/projects'
import { defineTool } from '../define'
import { omit } from '../views'

const projectId = z
  .string()
  .regex(PROJECT_ID)
  .describe('项目 ID（26 位 ULID，由 projects_list 返回）')

const cardOf = (p: ProjectCard) => ({
  id: p.id,
  name: p.name,
  description: p.description,
  type: p.type,
  version: p.version,
  path: p.path,
  location: p.location,
  health: p.health,
  tags: p.tags,
  packKinds: p.packKinds,
  git: p.git,
  componentIds: p.componentIds
})

const matches = (p: ProjectCard, query: string): boolean =>
  [p.name, p.description, p.path, ...p.tags].some((text) => text.toLowerCase().includes(query))

function listOf(overview: ProjectsOverview, input: { query: string; type?: string }) {
  const query = input.query.trim().toLowerCase()
  const projects = overview.projects
    .filter((p) => !input.type || p.type === input.type)
    .filter((p) => !query || matches(p, query))
  const ids = new Set(projects.map((p) => p.id))
  return {
    library: overview.library.path,
    projects: projects.map(cardOf),
    relations: overview.relations.filter((r) => ids.has(r.from) || ids.has(r.to)),
    missingPrerequisites: overview.missing.filter((m) => ids.has(m.from))
  }
}

const detailOf = (d: ProjectDetail) =>
  omit(d, ['iconUrl', 'backgroundUrl', 'coverPreset', 'appearance', 'editorAvailable'])

export const projectsList = defineTool({
  name: 'projects_list',
  group: 'projects',
  risk: 'read',
  title: '列出项目',
  description:
    '列出 NEMC Workbench 登记的本地项目（附加包 addon、地图 map、材质 texture）：ID、名称、类型、版本、路径、目录是否正常、Git 分支与改动数、绑定的平台组件 ID，以及项目之间的前置关系。可按名称、描述、路径或标签筛选。',
  input: {
    query: z.string().max(100).default('').describe('筛选文本；空为全部'),
    type: z.enum(PROJECT_TYPES).optional().describe('只看某种类型')
  },
  run: async (args, { call }) =>
    mapOk(await call('projects:overview', null), (o) => listOf(o, args))
})

export const projectDetail = defineTool({
  name: 'project_detail',
  group: 'projects',
  risk: 'read',
  title: '项目详情',
  description:
    '读取一个项目的详情：各个包（行为包或资源包、UUID、版本、最低引擎版本、manifest 依赖）、前置项目（本机是否已登记）、开发测试时一起装载的项目、Git 状态（分支、领先落后、最近提交、未提交的文件）、平台组件绑定。',
  input: { projectId },
  run: async ({ projectId: id }, { call }) => mapOk(await call('projects:peek', { id }), detailOf)
})

const prerequisites = (d: ProjectDetail) => ({
  prerequisites: d.prerequisites,
  testWith: d.testWith
})

export const projectAddDependency = defineTool({
  name: 'project_add_dependency',
  group: 'projects',
  risk: 'write',
  title: '添加前置项目',
  description:
    '把另一个已登记的项目记为这个项目的前置：写入项目的 .mcwb 与包的 manifest 依赖，开发测试时会一起装载。只在用户明确要求建立依赖关系时使用。',
  input: {
    projectId,
    dependencyProjectId: z
      .string()
      .regex(PROJECT_ID)
      .describe('作为前置的项目 ID（26 位 ULID，由 projects_list 返回）')
  },
  run: async (args, { call }) =>
    mapOk(
      await call('projects:relation-add', { id: args.projectId, target: args.dependencyProjectId }),
      prerequisites
    )
})

export const projectRemoveDependency = defineTool({
  name: 'project_remove_dependency',
  group: 'projects',
  risk: 'write',
  title: '移除前置项目',
  description:
    '移除这个项目记录的一个前置项目（同时从 manifest 依赖中删除）。只在用户明确要求时使用。',
  input: {
    projectId,
    dependencyProjectId: z
      .string()
      .regex(PROJECT_ID)
      .describe('要移除的前置项目 ID（26 位 ULID，由 projects_list 返回）')
  },
  run: async (args, { call }) =>
    mapOk(
      await call('projects:relation-remove', {
        id: args.projectId,
        target: args.dependencyProjectId
      }),
      prerequisites
    )
})
