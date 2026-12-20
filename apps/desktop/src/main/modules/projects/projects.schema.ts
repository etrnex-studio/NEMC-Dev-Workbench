import {
  COVER_PRESETS,
  GAME_RULES,
  PROJECT_ID,
  PROJECT_TYPES,
  WORKBENCH_LIMITS
} from '@workbench/workspace-core'
import { z } from 'zod'
import { isPlatformCarouselSlot, PLATFORM_ICON_SLOT } from '../../../shared/dto/listing'

const path = z.string().min(1).max(1024)
const id = z.string().regex(PROJECT_ID)
const projectType = z.enum(PROJECT_TYPES)

/** 资源库 index/projects.json：登记了哪些项目、在哪里；丢失后可以重新扫描生成。 */
const entrySchema = z.object({
  id,
  location: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('library'), dir: z.string().min(1).max(255) }),
    z.object({ kind: z.literal('external'), path })
  ]),
  /** 标记丢失时用来重建 .mcwb/workbench.json。 */
  name: z.string().max(64),
  type: projectType.nullable(),
  addedAt: z.number().int().nonnegative(),
  openedAt: z.number().int().nonnegative().nullable()
})

export const projectIndexSchema = z.object({
  version: z.literal(1),
  projects: z.array(entrySchema).max(2000)
})

export type ProjectIndexFile = z.infer<typeof projectIndexSchema>
export type ProjectEntry = z.infer<typeof entrySchema>

export const emptyProjectIndex = (): ProjectIndexFile => ({ version: 1, projects: [] })

export const idSchema = z.object({ id }).strict()

const gameType = z.union([z.literal(0), z.literal(1), z.literal(2)])
const difficulty = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)])
const generator = z.union([z.literal(1), z.literal(2)])
const seed = z.string().regex(/^-?\d{1,20}$/)
const flags = z
  .record(z.string().regex(/^[A-Za-z0-9_]{1,64}$/), z.boolean())
  .refine((r) => Object.keys(r).length <= 64)

const worldSettings = z
  .object({ gameType, difficulty, generator, seed: seed.nullable(), cheats: z.boolean() })
  .strict()

export const worldUpdateSchema = idSchema
  .extend({
    name: z.string().trim().min(1).max(WORKBENCH_LIMITS.name).optional(),
    gameType: gameType.optional(),
    difficulty: difficulty.optional(),
    cheats: z.boolean().optional(),
    rules: z.partialRecord(z.enum(GAME_RULES), z.boolean()).optional(),
    experiments: flags.optional(),
    seed: seed.optional(),
    generator: generator.optional()
  })
  .strict()

export const worldCreateSchema = idSchema.extend({ settings: worldSettings }).strict()

export const worldIconSchema = idSchema.extend({ source: z.enum(['file', 'cover']) }).strict()

const packKind = z.enum(['behavior', 'resource'])

export const listEntrySchema = idSchema
  .extend({ kind: packKind, uuid: z.string().min(1).max(64) })
  .strict()

export const packAddSchema = idSchema
  .extend({
    kind: packKind,
    name: z.string().trim().max(100),
    folder: z.string().regex(/^[a-z0-9_]{1,40}$/)
  })
  .strict()

export const packRemoveSchema = idSchema.extend({ path: z.string().min(1).max(260) }).strict()

const packPath = z.string().min(1).max(260)

export const uuidPlanSchema = idSchema.extend({ path: packPath }).strict()

/** others：确认一起改写依赖的其他项目。 */
export const uuidRegenerateSchema = idSchema
  .extend({ path: packPath, others: z.array(id).max(2000) })
  .strict()

export const createSchema = z
  .object({
    name: z.string().trim().min(1).max(64),
    description: z.string().max(500),
    type: projectType,
    namespace: z.string().regex(/^[a-z][a-z0-9_]{1,31}$/),
    includeBehavior: z.boolean(),
    includeResource: z.boolean(),
    initGit: z.boolean(),
    world: worldSettings.nullable()
  })
  .strict()

/** 确认登记或导入；type 为用户改选的类型，null 时按识别结果。 */
export const registerSchema = z
  .object({
    planId: z.uuid(),
    name: z.string().trim().min(1).max(64),
    initGit: z.boolean(),
    type: projectType.nullable()
  })
  .strict()

export type ImportChoice = z.infer<typeof registerSchema>

export const cloneSchema = z
  .object({
    url: z
      .url()
      .max(1024)
      .refine((u) => u.startsWith('https://'), '只支持 https 地址')
  })
  .strict()

export const scanSchema = z.object({ choose: z.boolean() }).strict()

const componentId = z.string().regex(/^\d{1,32}$/)

export const platformFetchSchema = z.object({ componentId }).strict()

export const planArchiveSchema = z.object({ componentId: componentId.nullable() }).strict()

export const importSchema = z
  .object({ keys: z.array(z.string().max(64)).min(1).max(200), initGit: z.boolean() })
  .strict()

export const deleteSchema = idSchema
  .extend({ confirmName: z.string().max(64), stopRunning: z.boolean().optional() })
  .strict()

export const commitSchema = idSchema.extend({ message: z.string().trim().min(1).max(500) }).strict()

export const publishSchema = idSchema
  .extend({ name: z.string().regex(/^[A-Za-z0-9._-]{1,100}$/), private: z.boolean() })
  .strict()

export const bindSchema = idSchema.extend({ componentId }).strict()

export const bindPlanSchema = idSchema.extend({ componentId, planId: z.uuid().nullable() }).strict()

const preset = z
  .number()
  .int()
  .min(0)
  .max(COVER_PRESETS - 1)

const imageSlotId = z
  .number()
  .int()
  .refine(
    (slotId) => slotId === PLATFORM_ICON_SLOT || isPlatformCarouselSlot(slotId),
    '不支持的平台图片槽位'
  )

const platformImageRef = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('slot'), slotId: imageSlotId }).strict(),
  z.object({ kind: z.literal('banner') }).strict(),
  z.object({ kind: z.literal('video-cover'), index: z.number().int().min(0).max(20) }).strict()
])

export const appearanceSchema = idSchema
  .extend({
    change: z.union([
      z
        .object({ target: z.literal('cover'), source: z.enum(['file', 'pack', 'default']) })
        .strict(),
      z.object({ target: z.literal('cover'), source: z.literal('gradient'), preset }).strict(),
      z.object({ target: z.literal('background'), source: z.enum(['file', 'default']) }).strict(),
      z
        .object({
          target: z.enum(['cover', 'background']),
          source: z.literal('platform'),
          componentId,
          image: platformImageRef.optional()
        })
        .strict()
    ])
  })
  .strict()

export const relationSchema = idSchema.extend({ target: id }).strict()

export const exportSchema = idSchema
  .extend({ format: z.enum(['mcaddon', 'mcworld', 'zip']) })
  .strict()

export const uuidPerComponentSchema = idSchema.extend({ enabled: z.boolean() }).strict()

export const bindingUuidsSchema = idSchema
  .extend({ componentId, mode: z.enum(['source', 'mapped']) })
  .strict()

const version = z.string().regex(/^\d{1,6}\.\d{1,6}\.\d{1,6}$/)

export const infoSchema = idSchema
  .extend({
    name: z.string().trim().min(1).max(WORKBENCH_LIMITS.name).optional(),
    description: z.string().max(WORKBENCH_LIMITS.description).optional(),
    tags: z
      .array(z.string().trim().min(1).max(WORKBENCH_LIMITS.tag))
      .max(WORKBENCH_LIMITS.tags)
      .optional(),
    type: projectType.optional()
  })
  .strict()

export const packsSchema = idSchema
  .extend({
    version: version.optional(),
    packs: z
      .array(
        z
          .object({
            path: z.string().min(1).max(260),
            name: z.string().trim().min(1).max(100).optional(),
            description: z.string().max(1000).optional(),
            minEngine: version.optional()
          })
          .strict()
      )
      .max(WORKBENCH_LIMITS.packs)
      .optional()
  })
  .strict()

export const remoteSchema = idSchema
  .extend({ url: z.string().trim().min(1).max(300).nullable() })
  .strict()
