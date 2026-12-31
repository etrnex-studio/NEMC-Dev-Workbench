/** 工具测试用的进程内调用：按通道给出假结果，记下每次调用。 */
import { isOk, ok, type Result } from '@workbench/shared'
import type { CallRoute } from '../../../../ipc/router'
import type { ToolOutput } from '../define'
import { MCP_TOOLS } from '../index'

export function fakeCall(responses: Record<string, unknown>) {
  const calls: [string, unknown][] = []
  const call = (async (channel: string, request: unknown): Promise<Result<unknown>> => {
    calls.push([channel, request])
    return ok(responses[channel])
  }) as unknown as CallRoute
  return { call, calls }
}

/** 按工具的参数定义补上默认值并运行前置校验后执行。 */
export async function runTool(name: string, args: unknown, call: CallRoute): Promise<ToolOutput> {
  const tool = MCP_TOOLS.find((t) => t.name === name)
  if (!tool) throw new Error(name)
  const parsed = tool.schema.parse(args)
  let prepared: unknown
  if (tool.preflight) {
    const pre = await tool.preflight(parsed, { call })
    if (!isOk(pre)) return pre
    prepared = pre.value
  }
  return tool.run(parsed, { call }, prepared)
}
