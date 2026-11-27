import { fail, type Failure } from '@workbench/shared'

/** 未预期的异常统一转为 internal，详情只写日志，不传给渲染进程。 */
export function toFailure(): Failure {
  return fail('internal', '内部错误，详情见日志')
}

/** 用于日志的异常描述；日志层会再做一次脱敏。 */
export function describeError(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`
  return String(error)
}
