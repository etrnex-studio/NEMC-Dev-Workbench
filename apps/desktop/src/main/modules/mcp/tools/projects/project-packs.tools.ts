/** 本地项目的包结构、UUID 重生与世界编辑：增删/重扫包、同步世界包列表、创建与修改世界配置、预览与重生 UUID。 */
import { z } from 'zod'
import { mapOk } from '@workbench/shared'
import { GAME_RULES, PROJECT_ID } from '@workbench/workspace-core'
import type { ProjectDetail } from '../../../../../shared/dto/projects'
import { defineTool } from '../define'

const projectId = z
  .string()
  .regex(PROJECT_ID)
  .describe('项目 ID（26 位 ULID，由 projects_list 返回）')
const packPath = z
  .string()
  .min(1)
  .max(260)
  .describe('包在项目内的相对路径（project_detail 的 packs[].path）')
const gameType = z
  .union([z.literal(0), z.literal(1), z.literal(2)])
  .describe('0 生存、1 创造、2 冒险')
const difficulty = z
  .union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)])
  .describe('0 和平、1 简单、2 普通、3 困难')
const generator = z.union([z.literal(1), z.literal(2)]).describe('1 无限、2 超平坦')
const seed = z
  .string()
  .regex(/^-?\d{1,20}$/)
  .describe('世界种子（数字字符串）')

const packsSummary = (d: ProjectDetail) => ({
  id: d.id,
  name: d.name,
  packs: d.packs,
  world: d.world
})

export const projectPackAdd = defineTool({
  name: 'project_pack_add',
  group: 'projects',
  risk: 'write',
  title: '新增行为包或资源包',
  description: '在项目根目录或世界容器内按模板新增一个行为包或资源包，并自动更新 .mcwb 的包列表。',
  input: {
    projectId,
    kind: z.enum(['behavior', 'resource']).describe('behavior 行为包或 resource 资源包'),
    name: z.string().trim().min(1).max(100).describe('包的显示名称'),
    folder: z
      .string()
      .regex(/^[a-z0-9_]{1,40}$/)
      .describe('包文件夹名（仅含小写字母、数字与下划线）')
  },
  run: async ({ projectId: id, kind, name, folder }, { call }) =>
    mapOk(await call('projects:pack-add', { id, kind, name, folder }), packsSummary)
})

export const projectPackRemove = defineTool({
  name: 'project_pack_remove',
  group: 'projects',
  risk: 'write',
  restricted: true,
  title: '移除项目包',
  description:
    '把项目内指定的包文件夹移入系统回收站，并从 .mcwb 包列表中移除。高风险操作，未开启“强制解禁权限”时不能设为允许。',
  input: { projectId, path: packPath },
  run: async ({ projectId: id, path }, { call }) =>
    mapOk(await call('projects:pack-remove', { id, path }), packsSummary)
})

export const projectRescanPacks = defineTool({
  name: 'project_rescan_packs',
  group: 'projects',
  risk: 'write',
  title: '重新扫描项目包',
  description:
    '重新扫描项目目录中的 manifest.json，更新 .mcwb 记录的包列表（手动增删包目录后使用）。',
  input: { projectId },
  run: async ({ projectId: id }, { call }) =>
    mapOk(await call('projects:rescan-packs', { id }), packsSummary)
})

export const projectPackListsSync = defineTool({
  name: 'project_pack_lists_sync',
  group: 'projects',
  risk: 'write',
  title: '同步世界包列表',
  description:
    '按项目当前的行为包与资源包更新世界目录里的 world_behavior_packs.json 与 world_resource_packs.json。',
  input: { projectId },
  run: async ({ projectId: id }, { call }) =>
    mapOk(await call('projects:pack-lists-sync', { id }), packsSummary)
})

export const projectWorldCreate = defineTool({
  name: 'project_world_create',
  group: 'projects',
  risk: 'write',
  title: '创建项目世界',
  description:
    '为尚无世界的地图或联机大厅项目创建一个初始世界（生成 level.dat 与 levelname.txt）。',
  input: {
    projectId,
    gameType,
    difficulty,
    generator,
    seed: seed.nullable().default(null).describe('世界种子；null 为随机'),
    cheats: z.boolean().default(true).describe('允许作弊')
  },
  run: async ({ projectId: id, ...settings }, { call }) =>
    mapOk(await call('projects:world-create', { id, settings }), packsSummary)
})

export const projectWorldUpdate = defineTool({
  name: 'project_world_update',
  group: 'projects',
  risk: 'write',
  title: '修改项目世界设置',
  description:
    '修改地图或联机大厅项目的世界属性（写入 level.dat 与 levelname.txt，写前自动备份）。只改传入的字段；已进入过的世界不能修改种子与世界类型。',
  input: {
    projectId,
    name: z.string().trim().min(1).max(64).optional().describe('世界名称'),
    gameType: gameType.optional(),
    difficulty: difficulty.optional(),
    cheats: z.boolean().optional(),
    rules: z.partialRecord(z.enum(GAME_RULES), z.boolean()).optional().describe('游戏规则开关'),
    experiments: z
      .record(z.string().regex(/^[A-Za-z0-9_]{1,64}$/), z.boolean())
      .refine((r) => Object.keys(r).length <= 64, '实验性玩法开关最多 64 项')
      .optional()
      .describe('实验性玩法开关'),
    seed: seed.optional(),
    generator: generator.optional()
  },
  run: async ({ projectId: id, ...change }, { call }) =>
    mapOk(await call('projects:world-update', { id, ...change }), packsSummary)
})

export const projectUuidPlan = defineTool({
  name: 'project_uuid_plan',
  group: 'projects',
  risk: 'read',
  title: '预览 UUID 重生影响',
  description:
    '只读预览重新生成某个包的 UUID 会影响哪些文件、哪些依赖本包的其他本地项目，以及是否会重置推送 UUID 设置。',
  input: { projectId, path: packPath },
  run: async ({ projectId: id, path }, { call }) => call('projects:uuid-plan', { id, path })
})

export const projectUuidRegenerate = defineTool({
  name: 'project_uuid_regenerate',
  group: 'projects',
  risk: 'write',
  title: '重新生成包 UUID',
  description:
    '重新生成指定包的 header 与 module UUID；调用前建议先用 project_uuid_plan 查看影响范围，并将需要一并更新依赖的其他项目 ID 填入 others。',
  input: {
    projectId,
    path: packPath,
    others: z.array(projectId).max(200).default([]).describe('需要同步改写依赖的其他项目 ID 列表')
  },
  run: async ({ projectId: id, path, others }, { call }) =>
    mapOk(await call('projects:uuid-regenerate', { id, path, others }), packsSummary)
})
