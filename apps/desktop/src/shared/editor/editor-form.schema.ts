/** 组件编辑表单（EditorFormInput）及其局部补丁的单一事实来源 Zod Schema。 */
import { z } from 'zod'
import { componentId, platformId, uploadId } from '../platform-ids.schema'

const text = (max: number) => z.string().max(max)
const int = z.number().int()
const richHtml = z.string().max(8_000_000)

const discountSchema = z
  .object({
    discount: int.min(1).max(100).describe('普通折扣百分比（1~100，如 80 表示八折）'),
    vipDiscount: int.min(1).max(100).nullable().describe('会员折扣百分比，无则传 null'),
    channelDiscount: int.min(1).max(100).nullable().describe('渠道折扣百分比，无则传 null'),
    channelVipDiscount: int.min(1).max(100).nullable().describe('渠道会员折扣百分比，无则传 null'),
    beginAt: int.min(0).describe('折扣开始时间戳（毫秒）'),
    endAt: int.min(0).describe('折扣结束时间戳（毫秒）')
  })
  .strict()

const mediaRefSchema = z
  .union([
    z
      .object({ kind: z.literal('keep') })
      .strict()
      .describe('保留平台当前已有文件'),
    z
      .object({
        kind: z.literal('upload'),
        uploadId: uploadId.describe('通过媒体上传工具获得的 uploadId')
      })
      .strict()
      .describe('替换为新上传的文件')
  ])
  .nullable()

const resourceRefSchema = z.union([
  z
    .object({
      kind: z.literal('keep'),
      id: platformId.describe('保留平台已有资源包 ID'),
      addVersion: z.boolean().describe('是否自动递增版本号')
    })
    .strict()
    .describe('保留已有资源包'),
  z
    .object({
      kind: z.literal('upload'),
      uploadId: uploadId.describe('由 platform_upload_project_package 上传获得的 uploadId'),
      addVersion: z.boolean().describe('是否自动递增版本号')
    })
    .strict()
    .describe('使用新上传的资源包')
])

const guideDraftSchema = z
  .object({
    tempId: platformId.describe('新建组件的攻略临时 ID'),
    title: text(16).min(1).describe('攻略标题（最多 16 字）'),
    html: richHtml.describe('攻略正文富文本 HTML')
  })
  .strict()

const lobbyPlayersSchema = z
  .object({
    min: int.min(0).max(10).describe('建议最少人数（0 表示不限）'),
    max: int.min(0).max(10).describe('建议最多人数（0 表示不限）'),
    limit: int.min(2).max(10).describe('房间最大人数限制（2~10）')
  })
  .strict()

const achievementSchema = z
  .object({
    config: resourceRefSchema.describe('成就配置包（zip 资源引用）'),
    background: mediaRefSchema.describe('成就页面底图（1000x1625）引用')
  })
  .strict()

const lobbySchema = z
  .object({
    antiCheat: z.boolean().describe('是否开启反作弊'),
    commercial: z.boolean().describe('是否支持商业化'),
    sync: z.boolean().nullable().describe('是否同时上架资源中心地图；不显示时传 null'),
    achievement: z
      .union([achievementSchema, z.literal(false)])
      .nullable()
      .describe('成就系统配置；关闭传 false，无权限保留原值传 null'),
    players: lobbyPlayersSchema.nullable().describe('游戏人数设置；不适用时传 null'),
    tags: z.array(int).max(20).nullable().describe('联机大厅专区分类 ID 列表；不适用时传 null'),
    competitive: z.boolean().describe('是否为竞技模式')
  })
  .strict()

const editorFormFields = {
  variant: z
    .enum(['new', 'legacy'])
    .describe('表单版本：new 新版分区表单，legacy 旧版表单；默认按账号 canSyncPc 决定'),
  name: text(200).trim().min(1).describe('组件名称（必填，1~200 字符）'),
  domainServer: z.boolean().nullable().describe('是否加入“我的山头”专区；旧版或不显示时传 null'),
  removeDomainReason: text(500).describe('移出“我的山头”专区原因；未移出传空串'),
  collection: z
    .union([
      z.object({ id: int.describe('合集 ID'), name: text(200).describe('合集名称') }).strict(),
      z.literal(false)
    ])
    .nullable()
    .describe('所属合集；不加入传 false，未开启合集功能传 null'),
  officialItem: z.boolean().nullable().describe('是否为第一方模组；无权限或未设置传 null'),
  original: z.boolean().describe('是否原创作品（前置模组强制为 true）'),
  proof: mediaRefSchema.describe('非原创作品的搬运或合作证明截图引用；原创传 null'),
  joint: z
    .union([
      z
        .object({
          name: text(100).describe('官方联动活动名称'),
          tags: z.array(text(100)).max(20).describe('官方联动类型标签列表')
        })
        .strict(),
      z.literal(false)
    ])
    .nullable()
    .describe('官方联动信息；不参与传 false，不显示时传 null'),
  tags: z
    .array(text(24))
    .max(5)
    .nullable()
    .describe('模组标签列表（最多 5 个，每项汉字按 2 字符计不超过 12）；更新未改传 null'),
  prerequisiteId: componentId.nullable().describe('前置模组组件 ID（纯数字）；无前置传 null'),
  activityDesc: text(2000).describe('活动或补充说明文本'),
  syncPc: z.boolean().nullable().describe('是否同步 PC 端；旧版或不显示时传 null'),
  priceType: text(40)
    .min(1)
    .describe(
      '定价类型：如 free 免费、diamond 钻石、nosale 非卖品、unrestricted_diamond 自定义钻石'
    ),
  price: int.min(0).max(1_000_000).describe('售价（钻石数量；free/nosale 为 0）'),
  priceRank: int.describe(
    '价格档位下标（free 为 -4，nosale 为 -6，档位模式钻石为 priceRanks 下标）'
  ),
  channelPrice: z
    .object({
      price: int.min(0).max(1_000_000).describe('渠道价格'),
      rank: int.describe('渠道价格档位')
    })
    .strict()
    .nullable()
    .describe('渠道价配置；未开通或非钻石传 null'),
  discounts: z.array(discountSchema).max(50).describe('限时折扣配置列表'),
  info: richHtml
    .nullable()
    .describe('组件详情富文本 HTML（必填，字数不超过 1000）；更新未改动时传 null 保留原文'),
  guides: z.array(guideDraftSchema).max(5).describe('新建组件附带的攻略草稿列表；已有组件传 []'),
  updateSummary: text(200).describe('版本更新摘要（最多 200 字符）'),
  weakOffline: z
    .object({
      enabled: z.boolean().describe('是否开启弱下架'),
      reason: text(2000).describe('弱下架原因')
    })
    .strict()
    .nullable()
    .describe('弱下架设置；未上架或未改动传 null'),
  priType: int
    .min(1)
    .describe('主类别码：1 地图、2 AddOn、3 材质光影、4 皮肤、5 礼包、6 联机大厅、9 前置模组'),
  subType: int.nullable().describe('次类别码（由 editor:context 的 consts.subTypes 提供）'),
  modSecondType: int.nullable().describe('次类别(新)码（AddOn 新版必填）'),
  effects: z
    .object({ pri: int.describe('主特效类别码'), sub: int.describe('次特效类别码') })
    .strict()
    .nullable()
    .describe('特效类别（次类别 isEffect 为 true 时必填）'),
  labels: z
    .array(int)
    .max(3)
    .describe(
      '推荐标签 ID 列表（最多 3 个，非第一方 AddOn 须含至少 1 个 1xx 玩法与 1 个 2xx 主题）'
    ),
  rarity: int.nullable().describe('资源品级码（4D 皮肤必填）'),
  playPlan: z
    .union([
      z
        .object({
          months: z
            .union([z.literal(0), z.literal(6), z.literal(12), z.literal(36)])
            .describe('畅玩计划月数：0/6/12/36')
        })
        .strict(),
      z.literal(false)
    ])
    .nullable()
    .describe('畅玩计划配置；不加入传 false，不适用传 null'),
  ea: z.boolean().nullable().describe('是否先行版；不适用时传 null'),
  mountCall: z.boolean().nullable().describe('是否开启坐骑召唤功能；地图/AddOn/联机大厅必填'),
  modVersion: text(20).nullable().describe('modAPI 版本号（如 "1.22"）；不适用传 null'),
  bodyType: z
    .union([text(64).min(1), int])
    .nullable()
    .describe('皮肤体型（有 bodyTypes 选项时必填）'),
  lobby: lobbySchema.nullable().describe('联机大厅专属配置；非联机大厅或未同步地图传 null'),
  resources: z
    .array(resourceRefSchema)
    .max(1)
    .describe(
      '资源包引用列表（最多 1 项，包含 kind="upload" 与 uploadId 或 kind="keep" 与已有 id）'
    ),
  channels: z
    .record(z.string().regex(/^\d{1,6}$/), mediaRefSchema)
    .refine((r) => Object.keys(r).length <= 64, '图片槽位最多 64 项')
    .describe(
      '展示图槽位映射，键为槽位 ID 字符串：如 "5" 为组件图标（256x256），"1001"~"1003" 为轮播图；不含视频封面（视频封面请填 video.cover）'
    ),
  banner: mediaRefSchema.describe('首页轮播推广图引用（940x450，皮肤与前置模组可传 null 或 keep）'),
  video: z
    .object({
      video: mediaRefSchema.describe('宣传视频 MP4 引用（需 H.264 16:9，<=90 秒）'),
      cover: mediaRefSchema.describe('视频封面图引用（992x558；区别于 channels["5"] 组件图标）')
    })
    .strict()
    .nullable()
    .describe('视频与封面；无视频或不允许视频的次类别传 null')
}

export const editorFormSchema = z.object(editorFormFields).strict()

const achievementPatchSchema = z
  .object({
    config: resourceRefSchema.optional().describe('成就配置包（zip 资源引用）'),
    background: mediaRefSchema.optional().describe('成就页面底图（1000x1625）引用')
  })
  .strict()

const lobbyPatchSchema = z
  .object({
    antiCheat: z.boolean().optional().describe('是否开启反作弊'),
    commercial: z.boolean().optional().describe('是否支持商业化'),
    sync: z.boolean().nullable().optional().describe('是否同时上架资源中心地图'),
    achievement: z
      .union([achievementPatchSchema, z.literal(false)])
      .nullable()
      .optional()
      .describe('成就系统配置（支持局部更新 config/background；关闭传 false；传 null 保留）'),
    players: lobbyPlayersSchema.nullable().optional().describe('游戏人数设置'),
    tags: z.array(int).max(20).nullable().optional().describe('联机大厅专区分类 ID 列表'),
    competitive: z.boolean().optional().describe('是否为竞技模式')
  })
  .strict()
  .nullable()
  .describe('联机大厅专属配置（仅传需修改的字段即可局部合并）')

const videoPatchSchema = z
  .object({
    video: mediaRefSchema.optional().describe('宣传视频 MP4 引用；不传则保留当前值'),
    cover: mediaRefSchema
      .optional()
      .describe('视频封面图引用（992x558，区别于 channels["5"]）；不传则保留当前值')
  })
  .strict()
  .nullable()
  .describe('视频与封面（支持仅修改 video 或 cover；传 null 清除）')

export const editorFormPatchSchema = z
  .object({
    ...editorFormFields,
    lobby: lobbyPatchSchema,
    video: videoPatchSchema
  })
  .partial()
  .strict()

export type EditorFormPatch = z.infer<typeof editorFormPatchSchema>
