import { z } from 'zod'
import { editorFormSchema } from '../../../../shared/editor/editor-form.schema'
import { componentId, platformId } from '../../../../shared/platform-ids.schema'

// 组件 ID 为纯数字；文件、攻略等其他 ID 只允许字母、数字、下划线与连字符
const id = componentId
const text = (max: number) => z.string().max(max)
const int = z.number().int()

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

// 演示数据的插图是 data: 地址，上限按此放宽；格式由主进程另行校验
const richHtml = z.string().max(8_000_000)

export const saveSchema = z
  .object({
    itemId: id.nullable(),
    form: editorFormSchema,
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
