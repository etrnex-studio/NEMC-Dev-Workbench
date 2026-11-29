/** 开发者平台发布与审核类写入工具：打包上传项目资源包、保存组件编辑/攻略、自测、提审、上架与加急。 */
import { z } from 'zod'
import type { EditorFormInput } from '../../../../../shared/dto/editor'
import { defineTool } from '../define'
import { itemId } from './platform.tools'

const CONFIRM =
  '这是对开发者平台的写入/审核类操作：只在用户明确要求时调用；未开启“强制解禁权限”时只能每次询问或停用，被拒绝时不要重试。'

const platformId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)

export const platformUploadProjectPackage = defineTool({
  name: 'platform_upload_project_package',
  group: 'platform',
  risk: 'platform',
  title: '打包上传项目资源包',
  description: `把工作台登记的本地项目打包并上传为开发者平台资源包，返回 uploadId（以及新建组件时的 planId），供后续 platform_editor_save 与 project_bind 使用。${CONFIRM}`,
  input: {
    projectId: z
      .string()
      .regex(/^[0-9A-HJKMNP-TV-Z]{26}$/)
      .describe('本地项目 ID'),
    componentId: itemId
      .nullable()
      .default(null)
      .describe('更新已有组件时传组件 ID；新建组件传 null'),
    priType: z
      .number()
      .int()
      .nullable()
      .default(null)
      .describe('一级类别码（如 2 AddOn、1 地图、3 材质光影）'),
    subType: z.number().int().nullable().default(null).describe('二级类别码，可为 null'),
    lobbySync: z.boolean().default(false).describe('是否联机大厅同步包')
  },
  run: async (args, { call }) => call('editor:upload-project-package', args)
})

export const platformEditorSave = defineTool({
  name: 'platform_editor_save',
  group: 'platform',
  risk: 'platform',
  title: '保存平台组件编辑',
  description: `新建或更新手机版组件表单（调用 editor:save）。更新前先用 platform_editor_item 读取原字段，替换资源包时先用 platform_upload_project_package 取得 uploadId。form 字段须符合平台组件编辑结构。${CONFIRM}`,
  input: {
    itemId: itemId.nullable().default(null).describe('已有组件 ID；新建组件传 null'),
    form: z.record(z.string(), z.unknown()).describe('完整的组件编辑表单对象（EditorFormInput）'),
    checkApply: z.boolean().nullable().default(true).describe('保存草稿传 true；不检查申请传 null')
  },
  run: async (args, { call }) =>
    call('editor:save', {
      itemId: args.itemId,
      form: args.form as unknown as EditorFormInput,
      checkApply: args.checkApply
    })
})

export const platformGuideSave = defineTool({
  name: 'platform_guide_save',
  group: 'platform',
  risk: 'platform',
  title: '保存组件攻略',
  description: `新建或修改已有组件的攻略（立即生效，不随表单保存提交）。${CONFIRM}`,
  input: {
    itemId,
    guideId: platformId.nullable().default(null).describe('修改已有攻略时传攻略 ID；新建传 null'),
    title: z.string().trim().min(1).max(16).describe('攻略标题（最多 16 字）'),
    html: z.string().min(1).max(1_000_000).describe('攻略富文本 HTML')
  },
  run: async (args, { call }) => call('editor:guide-save', args)
})

export const platformSelfTest = defineTool({
  name: 'platform_self_test',
  group: 'platform',
  risk: 'platform',
  title: '组件自测与撤销自测',
  description: `发起（action=start）或撤销（action=cancel）指定平台组件的自测流程。${CONFIRM}`,
  input: {
    itemId,
    action: z
      .enum(['start', 'cancel'])
      .default('start')
      .describe('start 发起自测；cancel 撤销自测'),
    skipCheck: z.boolean().default(false).describe('是否跳过前置检查'),
    confirmQueue: z.boolean().default(false).describe('排队较长时确认继续排队')
  },
  async run(args, { call }) {
    if (args.action === 'cancel') return call('listing:cancel-self-test', { id: args.itemId })
    return call('listing:self-test', {
      id: args.itemId,
      skipCheck: args.skipCheck,
      confirmQueue: args.confirmQueue
    })
  }
})

export const platformApplyReview = defineTool({
  name: 'platform_apply_review',
  group: 'platform',
  risk: 'platform',
  title: '组件提审与撤销审核',
  description: `提交（action=submit）或撤销（action=cancel）指定平台组件的审核。${CONFIRM}`,
  input: {
    itemId,
    action: z
      .enum(['submit', 'cancel'])
      .default('submit')
      .describe('submit 提交审核；cancel 撤销审核'),
    text: z.string().max(500).default('').describe('本次提审的更新说明或备注'),
    confirmQueue: z.boolean().default(false).describe('排队较长时确认继续排队'),
    conflict: z
      .object({
        mode: z.union([z.literal(1), z.literal(2)]),
        scopes: z.array(z.number().int().min(0).max(99)).min(1).max(42)
      })
      .nullable()
      .default(null)
      .describe('可选的模组冲突声明')
  },
  async run(args, { call }) {
    if (args.action === 'cancel') return call('listing:cancel-review', { id: args.itemId })
    return call('listing:apply-review', {
      id: args.itemId,
      input: {
        text: args.text,
        confirmQueue: args.confirmQueue,
        conflict: args.conflict
      }
    })
  }
})

export const platformOnline = defineTool({
  name: 'platform_online',
  group: 'platform',
  risk: 'platform',
  title: '组件上架与定时上架',
  description: `执行组件立即上架、定时上架（传 at 时间戳）或取消定时上架（action=cancel_schedule）。${CONFIRM}`,
  input: {
    itemId,
    action: z
      .enum(['online', 'cancel_schedule'])
      .default('online')
      .describe('online 立即或定时上架；cancel_schedule 取消定时上架'),
    at: z
      .number()
      .int()
      .min(0)
      .nullable()
      .default(null)
      .describe('定时上架时间戳（毫秒）；null 为立即上架'),
    platform: z.enum(['pe', 'pc', 'all']).nullable().default(null).describe('上架平台范围，可选')
  },
  async run(args, { call }) {
    if (args.action === 'cancel_schedule') {
      return call('listing:cancel-schedule', { id: args.itemId })
    }
    return call('listing:online', {
      id: args.itemId,
      input: { at: args.at, platform: args.platform }
    })
  }
})

export const platformUrgent = defineTool({
  name: 'platform_urgent',
  group: 'platform',
  risk: 'platform',
  title: '申请加急审核',
  description: `为处于审核中的平台组件提交加急审核申请。${CONFIRM}`,
  input: {
    itemId,
    reason: z.string().trim().min(1).max(2000).describe('加急理由')
  },
  run: async ({ itemId: id, reason }, { call }) => call('listing:urgent', { id, reason })
})
