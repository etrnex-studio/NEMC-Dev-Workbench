/** 工具测试用的进程内调用：按通道给出假结果，记下每次调用。 */
import { ok, type Result } from '@workbench/shared'
import type { CallRoute } from '../../../../ipc/router'
import { MCP_TOOLS } from '../index'

export function fakeCall(responses: Record<string, unknown>) {
  const calls: [string, unknown][] = []
  const call = (async (channel: string, request: unknown): Promise<Result<unknown>> => {
    calls.push([channel, request])
    return ok(responses[channel])
  }) as unknown as CallRoute
  return { call, calls }
}

/** 按工具的参数定义补上默认值后运行。 */
export function runTool(name: string, args: unknown, call: CallRoute) {
  const tool = MCP_TOOLS.find((t) => t.name === name)
  if (!tool) throw new Error(name)
  return tool.run(tool.schema.parse(args), { call })
}
