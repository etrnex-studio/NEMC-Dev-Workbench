import { z } from 'zod'
import { componentId, platformId } from '../webapp.schema'

// 组件 ID 为纯数字；文件、攻略等其他 ID 只允许字母、数字、下划线与连字符
const id = componentId
const text = (max: number) => z.string().max(max)
const int = z.number().int()
const uploadId = z.uuid()

export const itemSchema = z.object({ id }).strict()
export const keywordSchema = z.object({ keyword: text(100) }).strict()

export const imageSchema = z
  .object({
    bytes: z.instanceof(Uint8Array).refine((b) => b.byteLength <= 10 * 1024 * 1024),
    fileName: z.string().trim().min(1).max(200),
    width: int.min(1).max(4096),
    height: int.min(1).max(4096)
  })
  .strict()

export const videoDataSchema = z
  .object({
    bytes: z.instanceof(Uint8Array).refine((b) => b.byteLength <= 50 * 1024 * 1024),
    fileName: z.string().trim().min(1).max(200)
  })
  .strict()

// 资源包的类别：决定格式、通道与宽高限制
const packageCategory = {
  priType: int.nullable(),
  subType: int.nullable(),
  lobbySync: z.boolean()
}

export const fileSchema = z
  .object({ kind: z.enum(['proof', 'rich', 'package', 'achievement']), ...packageCategory })
  .strict()

export const projectPackageSchema = z
  .object({
    projectId: z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/),
    componentId: id.nullable(),
    ...packageCategory
  })
  .strict()

export const fileDataSchema = z
  .object({
    kind: z.enum(['proof', 'rich', 'package', 'achievement']),
    ...packageCategory,
    bytes: z.instanceof(Uint8Array).refine((b) => b.byteLength <= 512 * 1024 * 1024),
    fileName: z.string().trim().min(1).max(200)
  })
  .strict()

const mediaRef = z
  .union([
    z.object({ kind: z.literal('keep') }).strict(),
    z.object({ kind: z.literal('upload'), uploadId }).strict()
  ])
  .nullable()

// 演示数据的插图是 data: 地址，上限按此放宽；格式由主进程另行校验
const richHtml = z.string().max(8_000_000)

const discount = z
  .object({
    discount: int.min(1).max(100),
    vipDiscount: int.min(1).max(100).nullable(),
    channelDiscount: int.min(1).max(100).nullable(),
    channelVipDiscount: int.min(1).max(100).nullable(),
    beginAt: int.min(0),
    endAt: int.min(0)
  })
  .strict()

const resource = z.union([
  z.object({ kind: z.literal('keep'), id: platformId, addVersion: z.boolean() }).strict(),
  z.object({ kind: z.literal('upload'), uploadId, addVersion: z.boolean() }).strict()
])

const basics = {
  variant: z.enum(['new', 'legacy']),
  name: text(200).trim().min(1),
  domainServer: z.boolean().nullable(),
  removeDomainReason: text(500),
  collection: z
    .union([z.object({ id: int, name: text(200) }).strict(), z.literal(false)])
    .nullable(),
  officialItem: z.boolean().nullable(),
  original: z.boolean(),
  proof: mediaRef,
  joint: z
    .union([
      z.object({ name: text(100), tags: z.array(text(100)).max(20) }).strict(),
      z.literal(false)
    ])
    .nullable(),
  tags: z.array(text(24)).max(5).nullable(),
  prerequisiteId: id.nullable(),
  activityDesc: text(2000),
  syncPc: z.boolean().nullable()
}

const pricing = {
  priceType: text(40).min(1),
  price: int.min(0).max(1_000_000),
  priceRank: int,
  channelPrice: z
    .object({ price: int.min(0).max(1_000_000), rank: int })
    .strict()
    .nullable(),
  discounts: z.array(discount).max(50)
}

const content = {
  info: richHtml.nullable(),
  guides: z
    .array(z.object({ tempId: platformId, title: text(16).min(1), html: richHtml }).strict())
    .max(5),
  updateSummary: text(200),
  weakOffline: z
    .object({ enabled: z.boolean(), reason: text(2000) })
    .strict()
    .nullable()
}

const category = {
  priType: int.min(1),
  subType: int.nullable(),
  modSecondType: int.nullable(),
  effects: z.object({ pri: int, sub: int }).strict().nullable(),
  labels: z.array(int).max(3),
  rarity: int.nullable(),
  playPlan: z
    .union([
      z
        .object({ months: z.union([z.literal(0), z.literal(6), z.literal(12), z.literal(36)]) })
        .strict(),
      z.literal(false)
    ])
    .nullable(),
  ea: z.boolean().nullable(),
  mountCall: z.boolean().nullable(),
  modVersion: text(20).nullable(),
  bodyType: z.union([text(64).min(1), int]).nullable(),
  lobby: z
    .object({
      antiCheat: z.boolean(),
      commercial: z.boolean(),
      sync: z.boolean().nullable(),
      achievement: z
        .union([z.object({ config: resource, background: mediaRef }).strict(), z.literal(false)])
        .nullable(),
      // 建议人数 0–10，房间限制 2–10（与网页端的数字框相同）
      players: z
        .object({ min: int.min(0).max(10), max: int.min(0).max(10), limit: int.min(2).max(10) })
        .strict()
        .nullable(),
      tags: z.array(int).max(20).nullable(),
      competitive: z.boolean()
    })
    .strict()
    .nullable()
}

const media = {
  resources: z.array(resource).max(1),
  channels: z
    .record(z.string().regex(/^\d{1,6}$/), mediaRef)
    .refine((r) => Object.keys(r).length <= 64),
  banner: mediaRef,
  video: z.object({ video: mediaRef, cover: mediaRef }).strict().nullable()
}

export const saveSchema = z
  .object({
    itemId: id.nullable(),
    form: z.object({ ...basics, ...pricing, ...content, ...category, ...media }).strict(),
    checkApply: z.boolean().nullable()
  })
  .strict()

export const guideSchema = z.object({ itemId: id, guideId: platformId }).strict()

export const guideSaveSchema = z
  .object({
    itemId: id,
    guideId: platformId.nullable(),
    title: text(16).trim().min(1),
    html: richHtml
  })
  .strict()

export const applyReviewSchema = z
  .object({
    itemId: id,
    text: text(500),
    conflict: z
      .object({
        notify: z.union([z.literal(0), z.literal(1), z.literal(2)]),
        scopes: z.array(int.min(0).max(41)).max(42)
      })
      .strict()
      .nullable(),
    checkApply: z.boolean()
  })
  .strict()
