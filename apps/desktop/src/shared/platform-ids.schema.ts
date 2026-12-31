/** 平台业务 ID 与上传凭证的共享校验规则（供各域 schema 与 MCP 工具共用）。 */
import { z } from 'zod'

// 平台 ID 会拼进请求路径：只接受不会改变路径结构的字符（不含 / ? # . % 与空白）
/** 组件（作品）ID：纯数字。 */
export const componentId = z
  .string()
  .trim()
  .regex(/^\d{1,20}$/)

/** 其他平台 ID：字母、数字、下划线与连字符。 */
export const platformId = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{1,64}$/)

/** 按 ID 筛选的输入框：字符要求同上，可以为空。 */
export const idFilter = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{0,64}$/)

/** 上传凭证 UUID。 */
export const uploadId = z.uuid()
