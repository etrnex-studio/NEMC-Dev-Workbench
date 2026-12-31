/** 项目信息的修改：名称、简介与标签，各包的名称、描述与版本，Git 远程地址，封面；都会改写项目里的文件。 */
import { z } from 'zod'
import { fail, isOk, mapOk, ok, type Result } from '@workbench/shared'
import { PROJECT_ID } from '@workbench/workspace-core'
import type { AppearanceChange, ProjectDetail } from '../../../../../shared/dto/projects'
import { defineTool } from '../define'

const projectId = z
  .string()
  .regex(PROJECT_ID)
  .describe('项目 ID（26 位 ULID，由 projects_list 返回）')
const ZOD_CUSTOM = 'custom' as const
const version = z.string().regex(/^\d{1,6}\.\d{1,6}\.\d{1,6}$/)

/** 修改后返回的摘要：只给改动涉及的字段，完整信息用 project_detail。 */
const infoOf = (d: ProjectDetail) => ({
  name: d.name,
  description: d.description,
  tags: d.tags,
  version: d.version,
  packs: d.packs.map((p) => ({
    path: p.path,
    kind: p.kind,
    name: p.name,
    description: p.description,
    version: p.version,
    minEngine: p.minEngine
  })),
  remote: d.gitDetail?.remote ?? null,
  cover: d.appearance.cover
})

export const projectUpdateInfo = defineTool({
  name: 'project_update_info',
  group: 'projects',
  risk: 'write',
  title: '修改项目信息',
  description:
    '修改项目在工作台中的名称、简介与标签（写在项目的 .mcwb，随仓库同步）。改名不移动项目目录，也不改各包 manifest 里的名称（那个用 project_update_packs）。只改给出的字段。',
  input: {
    projectId,
    name: z.string().trim().min(1).max(64).optional(),
    description: z.string().max(500).optional(),
    tags: z
      .array(z.string().trim().min(1).max(32))
      .max(20)
      .optional()
      .describe('完整的标签列表（替换原有的）')
  },
  run: async ({ projectId: id, ...change }, { call }) =>
    mapOk(await call('projects:update-info', { id, ...change }), infoOf)
})

export const projectUpdatePacks = defineTool({
  name: 'project_update_packs',
  group: 'projects',
  risk: 'write',
  title: '修改包信息与版本',
  description:
    '修改各包 manifest.json 的 header：version 一次改所有包的版本（modules 中与原版本相同的一起改）；packs 按包的路径（project_detail 的 packs[].path）改名称、描述与最低引擎版本（min_engine_version）。只替换这些值，注释与格式保留；任何一个包无法解析时都不改。发布新版本前常用。',
  input: {
    projectId,
    version: version.optional().describe('新版本号，例如 1.2.0'),
    packs: z
      .array(
        z
          .object({
            path: z.string().min(1).max(260),
            name: z.string().trim().min(1).max(100).optional(),
            description: z.string().max(1000).optional(),
            minEngine: version.optional().describe('例如 1.20.0')
          })
          .strict()
      )
      .max(20)
      .optional()
  },
  run: async ({ projectId: id, ...change }, { call }) =>
    mapOk(await call('projects:update-packs', { id, ...change }), infoOf)
})

export const projectSetRemote = defineTool({
  name: 'project_set_remote',
  group: 'projects',
  risk: 'write',
  title: '设置 Git 远程',
  description:
    '设置项目仓库的 origin 地址（https 或 ssh，例如 https://github.com/owner/repo.git、git@github.com:owner/repo.git，不能带密码或令牌）；url 为 null 时移除 origin。项目要已经是 Git 仓库，且不在上层仓库中。不会推送。',
  input: {
    projectId,
    url: z.string().trim().min(1).max(300).nullable()
  },
  run: async ({ projectId: id, url }, { call }) =>
    mapOk(await call('projects:set-remote', { id, url }), infoOf)
})

export const projectSetCover = defineTool({
  name: 'project_set_cover',
  group: 'projects',
  risk: 'write',
  title: '设置项目封面',
  description:
    '设置项目在工作台中的封面：pack 用包图标（pack_icon.png）；gradient 用第 preset 套预设渐变（0–7）；platform 用关联的平台组件 componentId 的图标；default 恢复默认。从图片文件设置封面与背景需要用户在工作台界面中选择文件。',
  input: {
    projectId,
    source: z.enum(['default', 'pack', 'gradient', 'platform']),
    preset: z.number().int().min(0).max(7).optional().describe('source 为 gradient 时必填'),
    componentId: z
      .string()
      .regex(/^\d{1,20}$/)
      .optional()
      .describe('source 为 platform 时必填')
  },
  refine(args, ctx) {
    if (args.source === 'gradient' && args.preset === undefined) {
      ctx.addIssue({
        code: ZOD_CUSTOM,
        path: ['preset'],
        message: 'source 为 gradient 时必须提供 preset'
      })
    }
    if (args.source === 'platform' && args.componentId === undefined) {
      ctx.addIssue({
        code: ZOD_CUSTOM,
        path: ['componentId'],
        message: 'source 为 platform 时必须提供 componentId'
      })
    }
  },
  async run(args, { call }) {
    const change = coverChange(args)
    if (!isOk(change)) return change
    return mapOk(
      await call('projects:appearance', { id: args.projectId, change: change.value }),
      infoOf
    )
  }
})

function coverChange(args: {
  source: 'default' | 'pack' | 'gradient' | 'platform'
  preset?: number | undefined
  componentId?: string | undefined
}): Result<AppearanceChange> {
  const missing = (field: string) =>
    fail('invalid', `source 为 ${args.source} 时需要 ${field}`, { code: 'invalid_request' })
  if (args.source === 'gradient') {
    return args.preset === undefined
      ? missing('preset')
      : ok({ target: 'cover', source: 'gradient', preset: args.preset })
  }
  if (args.source === 'platform') {
    return args.componentId === undefined
      ? missing('componentId')
      : ok({ target: 'cover', source: 'platform', componentId: args.componentId })
  }
  return ok({ target: 'cover', source: args.source })
}
