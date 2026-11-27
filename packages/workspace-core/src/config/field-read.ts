/** .mcwb/workbench.json 的字段校验：不合法时抛出 FieldError，由 parseWorkbench 转为 invalid 结果。 */
import { asObject, type JsonObject } from '../manifest/json-read'
import { textLength } from './workbench-limits'

export class FieldError extends Error {}

export function invalid(field: string, reason: string): never {
  throw new FieldError(`.mcwb/workbench.json 的 ${field} ${reason}`)
}

export function text(
  value: unknown,
  field: string,
  max: number = Number.POSITIVE_INFINITY
): string {
  if (typeof value !== 'string') invalid(field, '必须是字符串')
  if (textLength(value) > max) invalid(field, `不能超过 ${max} 个字符`)
  return value
}

export function optionalText(value: unknown, field: string): string | undefined {
  return value === undefined ? undefined : text(value, field)
}

export function object(value: unknown, field: string): JsonObject {
  const obj = asObject(value)
  if (!obj) invalid(field, '必须是对象')
  return obj
}

export function array(
  value: unknown,
  field: string,
  max: number = Number.POSITIVE_INFINITY
): unknown[] {
  if (!Array.isArray(value)) invalid(field, '必须是数组')
  if (value.length > max) invalid(field, `最多 ${max} 项`)
  return value
}

export function optionalArray(value: unknown, field: string, max?: number): unknown[] {
  return value === undefined ? [] : array(value, field, max)
}

export function oneOf<T extends string>(value: unknown, field: string, options: readonly T[]): T {
  const found = options.find((option) => option === value)
  if (found === undefined) invalid(field, `必须是 ${options.join('、')} 之一`)
  return found
}
