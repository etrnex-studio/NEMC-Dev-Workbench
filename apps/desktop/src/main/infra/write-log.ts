import { isOk } from '@workbench/shared'
import type { Result } from '@workbench/shared'

const MAX_MESSAGE = 120

/**
 * 写操作日志：端点名与结果类别；失败时附上错误码与说明（只含阶段、状态码等，不含请求体与凭据）。
 */
export function writeOutcome(endpoint: string, result: Result<unknown>, demo: boolean): string {
  const tag = demo ? '（演示）' : ''
  if (isOk(result)) return `写操作 ${endpoint}：ok${tag}`
  const code = result.code ? ` ${result.code}` : ''
  const message = result.message.slice(0, MAX_MESSAGE)
  return `写操作 ${endpoint}：${result.kind}${code}${tag} ${message}`.trimEnd()
}
