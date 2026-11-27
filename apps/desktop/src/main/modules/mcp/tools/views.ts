/** 工具输出的整理：去掉不适合交给模型的字段（data: 图片、展示用的地址），按存档找运行中的日志来源。 */
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { LogSourceView } from '../../../../shared/dto/logs'
import { isRunning } from '../../../../shared/dto/testing'
import type { ToolContext } from './define'

export function omit<T extends object, K extends keyof T>(
  value: T,
  keys: readonly K[]
): Omit<T, K> {
  const copy: Partial<T> = { ...value }
  for (const key of keys) delete copy[key]
  return copy as Omit<T, K>
}

/** 平台的分页：page 从 1 开始，转成平台的偏移量。 */
export const pageQuery = (page: number, size: number) => ({ start: (page - 1) * size, span: size })

/** 存档最近一次运行的日志来源；selector 为 live 时只认还在运行的实例。 */
export async function sourceOfSave(
  ctx: ToolContext,
  saveId: string,
  selector: 'live' | 'latest'
): Promise<Result<LogSourceView>> {
  const sources = await ctx.call('logs:sources', null)
  if (!isOk(sources)) return sources
  const [source] = sources.value
    .filter((s) => s.kind === 'live' && s.saveId === saveId)
    .filter((s) => selector === 'latest' || isRunning(s.state))
    .sort((a, b) => b.startedAt - a.startedAt)
  if (source) return ok(source)
  return fail('invalid', `存档 ${saveId} 没有运行中的实例：先用 testing_launch 启动`, {
    code: 'save_not_running',
    params: { saveId }
  })
}
