/** studio-editor IPC 入参 zod 校验 schema。 */
import { z } from 'zod'
import { JSON_UI_CONTROL_KINDS } from '../../../shared/dto/studio-editor'

const idSchema = z.string().trim().min(1).max(128)
const pathSchema = z.string().trim().min(1).max(1024)
const MAX_SERIALIZED_JSON_BYTES = 262_144

const boundedRecordSchema = z.record(z.string(), z.unknown()).refine(
  (val) => {
    try {
      return JSON.stringify(val).length <= MAX_SERIALIZED_JSON_BYTES
    } catch {
      return false
    }
  },
  { message: '对象体积超出上限' }
)

const baseRenderOpts = {
  ref: z.string().trim().max(256).optional(),
  width: z.number().int().min(64).max(2048).optional(),
  height: z.number().int().min(64).max(2048).optional(),
  preset: z.enum(['', 'desktop', 'mobile', 'mobile_safezone']).optional(),
  safezoneInsets: z
    .tuple([z.number().int().min(0).max(200), z.number().int().min(0).max(200)])
    .optional(),
  scenario: z.string().max(128).optional(),
  skipRaster: z.boolean().optional()
}

const renderOpts = {
  ...baseRenderOpts,
  target: z.enum(['live', 'draft']).optional()
}

const mutationSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('add'),
      parentPath: pathSchema,
      controlType: z.enum(JSON_UI_CONTROL_KINDS)
    })
    .strict(),
  z.object({ kind: z.literal('delete'), targetPath: pathSchema }).strict(),
  z.object({ kind: z.literal('duplicate'), targetPath: pathSchema }).strict(),
  z
    .object({
      kind: z.literal('rename'),
      targetPath: pathSchema,
      nextName: z.string().trim().min(1).max(128)
    })
    .strict(),
  z
    .object({
      kind: z.literal('setProps'),
      targetPath: pathSchema,
      patch: boundedRecordSchema
    })
    .strict(),
  z.object({ kind: z.literal('toggleVisible'), targetPath: pathSchema }).strict(),
  z
    .object({ kind: z.literal('setBaseScreen'), targetPath: pathSchema, inherit: z.boolean() })
    .strict(),
  z
    .object({
      kind: z.literal('paste'),
      parentPath: pathSchema,
      key: z.string().trim().min(1).max(256),
      control: boundedRecordSchema
    })
    .strict(),
  z
    .object({
      kind: z.literal('move'),
      targetPath: pathSchema,
      newParentPath: pathSchema,
      index: z.number().int().min(0).max(2048).optional()
    })
    .strict()
])

export const openProjectSchema = z
  .object({ projectId: idSchema, filePath: pathSchema.optional() })
  .strict()
export const windowStateSchema = z.object({ windowId: idSchema }).strict()
export const openFileSchema = z
  .object({
    windowId: idSchema,
    projectId: idSchema,
    filePath: pathSchema,
    initialSelectedPath: pathSchema.optional()
  })
  .strict()
export const createUiFileSchema = z
  .object({
    windowId: idSchema,
    projectId: idSchema,
    packRoot: pathSchema,
    fileName: z.string().trim().min(1).max(80),
    namespace: z.string().trim().min(1).max(80),
    template: z.enum(['panel', 'base_screen', 'dialog']).optional()
  })
  .strict()
export const createProjectFileSchema = z
  .object({
    projectId: idSchema,
    kind: z.enum(['json_config', 'python_script']),
    fileName: z.string().trim().min(1).max(80)
  })
  .strict()
export const tabActivateSchema = z
  .object({ windowId: idSchema, tabId: idSchema.nullable() })
  .strict()
export const tabCloseSchema = z
  .object({
    windowId: idSchema,
    tabId: idSchema,
    force: z.boolean().optional()
  })
  .strict()
export const tabDetachSchema = z.object({ windowId: idSchema, tabId: idSchema }).strict()
export const tabMergeSchema = z
  .object({
    fromWindowId: idSchema,
    toWindowId: idSchema,
    tabId: idSchema
  })
  .strict()
export const jsonUiRenderSchema = z.object({ tabId: idSchema, ...renderOpts }).strict()
export const jsonUiNodePreviewSchema = z
  .object({
    tabId: idSchema,
    nodePath: pathSchema,
    ...renderOpts
  })
  .strict()
export const jsonUiMutateSchema = z
  .object({
    tabId: idSchema,
    mutation: mutationSchema,
    targetFile: pathSchema.optional(),
    notifyRenderer: z.boolean().optional(),
    ...renderOpts
  })
  .strict()
export const jsonUiBatchSchema = z
  .object({
    tabId: idSchema,
    mutations: z.array(mutationSchema).min(1).max(64),
    notifyRenderer: z.boolean().optional(),
    ...renderOpts
  })
  .strict()
export const jsonUiScreenshotSchema = z.object({ tabId: idSchema, ...renderOpts }).strict()
export const draftPreviewSchema = z.object({ tabId: idSchema, ...baseRenderOpts }).strict()
export const draftApplySchema = z
  .object({
    tabId: idSchema,
    notifyRenderer: z.boolean().optional(),
    ...baseRenderOpts
  })
  .strict()
export const draftDiscardSchema = z
  .object({
    tabId: idSchema,
    notifyRenderer: z.boolean().optional()
  })
  .strict()
export const mockupUpsertSchema = z
  .object({
    tabId: idSchema,
    variantId: z.string().trim().min(1).max(64).optional(),
    title: z.string().trim().min(1).max(80),
    width: z.number().int().min(120).max(1920).optional(),
    height: z.number().int().min(120).max(1080).optional(),
    html: z.string().min(1).max(120_000),
    css: z.string().max(60_000).optional(),
    notes: z.string().max(1000).optional()
  })
  .strict()
export const mockupListSchema = z.object({ tabId: idSchema }).strict()
export const mockupIdSchema = z.object({ tabId: idSchema, mockupId: idSchema }).strict()
export const designAssetsSchema = z
  .object({
    tabId: idSchema,
    query: z.string().trim().max(120).optional(),
    kind: z.enum(['all', 'textures', 'controls']).optional(),
    limit: z.number().int().min(1).max(120).optional()
  })
  .strict()
export const listSessionsSchema = z.null()
export const checkpointCreateSchema = z
  .object({
    tabId: idSchema,
    label: z.string().trim().max(80).optional()
  })
  .strict()
export const checkpointListSchema = z.object({ tabId: idSchema }).strict()
export const checkpointRestoreSchema = z
  .object({
    tabId: idSchema,
    checkpointId: idSchema,
    notifyRenderer: z.boolean().optional(),
    ...baseRenderOpts
  })
  .strict()
export const inspectSourceNodeSchema = z
  .object({
    projectId: idSchema,
    filePath: pathSchema,
    nodePath: pathSchema
  })
  .strict()
export const saveSourceFileSchema = z
  .object({
    projectId: idSchema,
    filePath: pathSchema
  })
  .strict()
export const historyStepSchema = z
  .object({
    tabId: idSchema,
    notifyRenderer: z.boolean().optional(),
    ...baseRenderOpts
  })
  .strict()
export const sessionSaveSchema = z.object({ tabId: idSchema }).strict()
export const sessionReloadSchema = z.object({ tabId: idSchema, ...baseRenderOpts }).strict()
export const projectFontsSchema = z
  .object({
    projectId: idSchema,
    names: z.array(z.string().trim().min(1).max(128)).max(24).optional()
  })
  .strict()
export const glyphSheetsSchema = z
  .object({
    projectId: idSchema,
    pages: z.array(z.string().trim().min(1).max(16)).max(64)
  })
  .strict()
export const projectTexturesSchema = z
  .object({
    projectId: idSchema,
    textures: z.array(z.string().trim().min(1).max(260)).max(128)
  })
  .strict()
export const projectFileActionSchema = z
  .object({ projectId: idSchema, filePath: pathSchema })
  .strict()
export const windowCloseConfirmSchema = z
  .object({
    windowId: idSchema,
    action: z.enum(['save-and-close', 'discard-and-close'])
  })
  .strict()
