/** 对运行中实例的调试：动态执行代码、JSON UI 调试器与 Native 性能分析（MCDK 的 execute_code、jsonui_debugger、mc_profiler）。 */
import { fail, isOk, mapOk, ok, type Result } from '@workbench/shared'
import type {
  CodeRunResult,
  CodeSide,
  JsonUiChildren,
  JsonUiNode,
  JsonUiScreens,
  PerfAvailability,
  PerfJob
} from '../../../../shared/dto/logs'
import type { TestingCtx } from '../testing.ctx'
import type { McdkCliPort, McdkTargetPort } from '../testing.ports'
import {
  availabilityOf,
  childrenOf,
  jobOf,
  rootsOf,
  screensOf,
  toolBody,
  type ToolBody
} from './inspect.envelope'

/** 运行中且已进入存档的实例。 */
async function readyTarget(
  ctx: TestingCtx,
  sourceId: string
): Promise<Result<{ cli: McdkCliPort; target: McdkTargetPort }>> {
  const source = ctx.registry.get(sourceId)
  const target = source?.live ? source.target : null
  if (!source || !target) return fail('invalid', '这个实例已经结束', { code: 'not_live' })
  if (source.state !== 'ready') {
    return fail('invalid', '游戏进入存档后才能使用', { code: 'not_ready' })
  }
  return mapOk(await ctx.deps.mcdk.cli(), (cli) => ({ cli, target }))
}

async function callTool(
  ctx: TestingCtx,
  sourceId: string,
  call: { tool: string; args: object }
): Promise<Result<ToolBody>> {
  const ready = await readyTarget(ctx, sourceId)
  if (!isOk(ready)) return ready
  const called = await ready.value.cli.call(ready.value.target, call.tool, call.args)
  return isOk(called) ? toolBody(called.value) : called
}

/** 动态调试：在客户端或服务端执行 Python 代码。 */
export async function executeCode(
  ctx: TestingCtx,
  input: { sourceId: string; code: string; side: CodeSide }
): Promise<Result<CodeRunResult>> {
  const ready = await readyTarget(ctx, input.sourceId)
  if (!isOk(ready)) return ready
  const started = Date.now()
  const called = await ready.value.cli.call(ready.value.target, 'execute_code', {
    code: input.code,
    is_client: input.side === 'client'
  })
  return mapOk(called, (c) => ({ ok: c.ok, output: c.output, durationMs: Date.now() - started }))
}

const jsonUi = (ctx: TestingCtx, sourceId: string, cmd: string) =>
  callTool(ctx, sourceId, { tool: 'jsonui_debugger', args: { cmd } })

export const jsonUiScreens = async (
  ctx: TestingCtx,
  sourceId: string
): Promise<Result<JsonUiScreens>> =>
  mapOk(await jsonUi(ctx, sourceId, '/screens'), (b) => screensOf(b.data))

/** 界面的根控件：原版界面的候选根与这个界面上的模组自定义界面（模组界面列不出来时只用候选根）。 */
export async function jsonUiRoots(
  ctx: TestingCtx,
  input: { sourceId: string; screen: string }
): Promise<Result<JsonUiNode[]>> {
  const overview = await jsonUi(
    ctx,
    input.sourceId,
    `/overview --screen=${input.screen} --child-limit=50`
  )
  if (!isOk(overview)) return overview
  const modUi = await jsonUi(ctx, input.sourceId, '/mod-ui --children-depth=0')
  return ok(rootsOf(overview.value.data, isOk(modUi) ? modUi.value.data : null, input.screen))
}

export async function jsonUiChildren(
  ctx: TestingCtx,
  input: { sourceId: string; screen: string; path: string }
): Promise<Result<JsonUiChildren>> {
  const cmd = `/children ${input.screen} ${input.path} --detail --limit=200`
  return mapOk(await jsonUi(ctx, input.sourceId, cmd), (b) => childrenOf(b.data))
}

/** 控件的类型、可见性、尺寸位置、布局与文本，整理成缩进的 JSON 文本。 */
export async function jsonUiNode(
  ctx: TestingCtx,
  input: { sourceId: string; screen: string; path: string }
): Promise<Result<string>> {
  const cmd = `/node ${input.screen} ${input.path} --fields=basic,layout,text`
  return mapOk(await jsonUi(ctx, input.sourceId, cmd), (b) => JSON.stringify(b.data, null, 2))
}

/** mc_profiler 的一个操作（op 与它的参数）。 */
const profiler = (ctx: TestingCtx, sourceId: string, request: { op: string; args: object }) =>
  callTool(ctx, sourceId, { tool: 'mc_profiler', args: request })

const jobResult = (body: Result<ToolBody>): Result<PerfJob> =>
  isOk(body) ? jobOf(body.value.job) : body

export const perfDoctor = async (
  ctx: TestingCtx,
  sourceId: string
): Promise<Result<PerfAvailability>> =>
  mapOk(await profiler(ctx, sourceId, { op: '/doctor', args: { kind: 'native.cpu' } }), (b) =>
    availabilityOf(b.data)
  )

/** 开始采集；结果保存到磁盘（项目的 .mcdev/profiles），供性能分析窗口读取完整数据。 */
export async function perfStart(
  ctx: TestingCtx,
  input: { sourceId: string; seconds: number }
): Promise<Result<PerfJob>> {
  const args = { kind: 'native.cpu', duration_seconds: input.seconds, storage: 'disk' }
  return jobResult(await profiler(ctx, input.sourceId, { op: '/start', args }))
}

export async function perfStatus(
  ctx: TestingCtx,
  input: { sourceId: string; jobId: string }
): Promise<Result<PerfJob>> {
  return jobResult(
    await profiler(ctx, input.sourceId, { op: '/status', args: { job_id: input.jobId } })
  )
}

export async function perfStop(
  ctx: TestingCtx,
  input: { sourceId: string; jobId: string }
): Promise<Result<PerfJob>> {
  return jobResult(
    await profiler(ctx, input.sourceId, { op: '/stop', args: { job_id: input.jobId } })
  )
}
