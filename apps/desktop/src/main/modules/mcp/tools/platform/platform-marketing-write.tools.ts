/** 开发者平台营销推广类写入工具：提交推广位申请、报名秒杀、报名/取消折扣活动、报名评测活动。 */
import { z } from 'zod'
import { fail } from '@workbench/shared'
import { idFilter, platformId, uploadId } from '../../../../../shared/platform-ids.schema'
import { defineTool } from '../define'
import { itemId } from './platform.tools'

const CONFIRM =
  '这是对开发者平台营销活动的写入操作：只在用户明确要求时调用；未开启“强制解禁权限”时只能每次询问或停用，被拒绝时不要重试。'
const ZOD_CUSTOM = 'custom' as const

export const platformPromotionSubmit = defineTool({
  name: 'platform_promotion_submit',
  group: 'platform',
  risk: 'platform',
  title: '提交推广申请',
  description: `向指定推广位与档期提交作品推广申请（可先用 platform_promotion_overview 查看推广位 ID 与档期）。${CONFIRM}`,
  input: {
    positionId: platformId.describe('推广位 ID'),
    weekStart: z.number().int().min(0).describe('投放周起始时间戳'),
    itemId,
    itemCategory: z.enum(['comp', 'multi', 'pe', 'pe_multi']).describe('作品类别'),
    imageUrl: z.url().max(2048).describe('已上传到平台的推广图 URL'),
    extra: z.string().max(1000).default('').describe('补充说明'),
    specialPromotion: z.boolean().default(false).describe('是否专项推广'),
    pushTitle: z.string().max(15).optional(),
    pushContent: z.string().max(50).optional(),
    activity: z.string().max(1_000_000).optional(),
    feature: z.string().max(1_000_000).optional(),
    update: z.string().max(1_000_000).optional(),
    bid: z.number().int().min(1).max(10_000_000).optional().describe('竞价制出价（可选）'),
    confirmRepeat: z.boolean().default(false).describe('重复申请时确认提交')
  },
  run: async ({ confirmRepeat, ...input }, { call }) =>
    call('promotion:submit', { input, confirmRepeat })
})

export const platformFlashSaleApply = defineTool({
  name: 'platform_flash_sale_apply',
  group: 'platform',
  risk: 'platform',
  title: '报名秒杀活动',
  description: `为指定组件报名指定日期的平台秒杀活动（可先用 platform_flash_sale 查看可报名日历）。${CONFIRM}`,
  input: {
    itemId,
    date: z
      .string()
      .regex(/^\d{8}$/)
      .describe('秒杀日期 YYYYMMDD'),
    quantity: z
      .number()
      .int()
      .min(1000)
      .max(10_000)
      .multipleOf(1000)
      .describe('限量份数（1000–10000，1000 的整数倍）')
  },
  run: async (args, { call }) => call('flash-sale:apply', args)
})

export const platformDiscountJoin = defineTool({
  name: 'platform_discount_join',
  group: 'platform',
  risk: 'platform',
  title: '报名或取消折扣活动',
  description: `为组件报名（action=join）或取消（action=cancel）平台折扣活动。${CONFIRM}`,
  input: {
    action: z.enum(['join', 'cancel']).default('join').describe('join 报名；cancel 取消'),
    activityId: platformId.describe('折扣活动 ID'),
    moduleId: platformId.optional().describe('报名时必填：活动分组 ID'),
    itemIds: z.array(itemId).min(1).max(10).describe('组件 ID 列表（取消时取第一个）'),
    discount: z
      .number()
      .int()
      .min(1)
      .max(100)
      .optional()
      .describe('报名时必填：折扣百分比（如 80 表示 8 折）'),
    partitionId: idFilter.default('').describe('可选分区 ID'),
    intro: z.string().max(200).default('').describe('活动推荐语')
  },
  refine(args, ctx) {
    if (args.action !== 'join') return
    if (!args.moduleId) {
      ctx.addIssue({
        code: ZOD_CUSTOM,
        path: ['moduleId'],
        message: 'action=join 时必须提供 moduleId'
      })
    }
    if (args.discount === undefined) {
      ctx.addIssue({
        code: ZOD_CUSTOM,
        path: ['discount'],
        message: 'action=join 时必须提供 discount'
      })
    }
  },
  async run(args, { call }) {
    if (args.action === 'cancel') {
      const target = args.itemIds[0]
      if (!target) return fail('invalid', '缺少要取消的组件 ID', { code: 'invalid_request' })
      return call('discount:cancel', { activityId: args.activityId, itemId: target })
    }
    if (!args.moduleId || args.discount === undefined) {
      return fail('invalid', '报名折扣活动需要提供 moduleId 与 discount', {
        code: 'invalid_request'
      })
    }
    return call('discount:join', {
      activityId: args.activityId,
      moduleId: args.moduleId,
      itemIds: args.itemIds,
      discount: args.discount,
      partitionId: args.partitionId,
      intro: args.intro
    })
  }
})

export const platformReviewActivityJoin = defineTool({
  name: 'platform_review_activity_join',
  group: 'platform',
  risk: 'platform',
  title: '报名评测活动',
  description: `为指定组件报名平台评测/专题活动（可先用 platform_review_activities 查看活动与模块 ID）。${CONFIRM}`,
  input: {
    activityId: platformId.describe('活动 ID'),
    moduleId: platformId.describe('活动模块 ID'),
    itemId,
    introHtml: z.string().min(1).max(1_000_000).describe('作品介绍富文本 HTML'),
    imageIds: z
      .array(uploadId)
      .max(3)
      .default([])
      .describe('已上传的配图 uploadId 列表（最多 3 张）'),
    videoId: uploadId.nullable().default(null).describe('已上传的配图视频 uploadId，可选')
  },
  run: async (args, { call }) => call('review-activity:join', args)
})
