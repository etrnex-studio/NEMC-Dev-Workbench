/** 性能分析的结果与窗口：项目里保存的采集记录、完整数据集、用 Tracy Profiler 打开采集或实时连接游戏。 */
import { fail, isOk, mapOk, ok, type Result } from '@workbench/shared'
import type { PerfDataset, PerfResultView } from '../../../../shared/dto/logs'
import type { TestingCtx } from '../testing.ctx'
import { mcdkProjectOf } from '../testing.paths'
import { listProfiles, readDataset, traceOf } from './inspect.profiles'

/** 来源所属项目的 MCDK 项目目录（性能分析结果在它的 .mcdev/profiles 下）。 */
async function mcdkProjectFor(ctx: TestingCtx, sourceId: string): Promise<Result<string>> {
  const source = ctx.registry.get(sourceId)
  if (!source) return fail('invalid', '日志来源不存在', { code: 'unknown_source' })
  return mapOk(await ctx.deps.projects.packsOf(source.projectId), (p) => mcdkProjectOf(p.dir))
}

export async function perfResults(
  ctx: TestingCtx,
  sourceId: string
): Promise<Result<PerfResultView[]>> {
  const project = await mcdkProjectFor(ctx, sourceId)
  return isOk(project) ? ok(await listProfiles(project.value)) : project
}

export async function perfDataset(
  ctx: TestingCtx,
  input: { sourceId: string; jobId: string }
): Promise<Result<PerfDataset>> {
  const project = await mcdkProjectFor(ctx, input.sourceId)
  return isOk(project) ? readDataset(project.value, input.jobId) : project
}

/** 用 Tracy Profiler 打开一次 Native 采集的 capture.tracy。 */
export async function openCapture(
  ctx: TestingCtx,
  input: { sourceId: string; jobId: string }
): Promise<Result<null>> {
  const project = await mcdkProjectFor(ctx, input.sourceId)
  return isOk(project) ? ctx.deps.openTracy(traceOf(project.value, input.jobId)) : project
}

/** 用 Tracy Profiler 实时连接这个实例的游戏进程（进程号取自 mcdk ps）。 */
export async function tracyLive(
  ctx: TestingCtx,
  sourceId: string
): Promise<Result<{ port: number | null }>> {
  const source = ctx.registry.get(sourceId)
  const target = source?.live ? source.target : null
  if (!target) return fail('invalid', '这个实例已经结束', { code: 'not_live' })
  const cli = await ctx.deps.mcdk.cli()
  if (!isOk(cli)) return cli
  const listed = await cli.value.ps(target.project)
  if (!isOk(listed)) return listed
  const pid = listed.value.find((s) => s.name === target.session)?.gamePid
  return pid
    ? ctx.deps.connectTracy(pid)
    : fail('invalid', '游戏进程还没有启动', { code: 'no_pid' })
}

/** 打开（或聚焦）性能分析窗口并切到这个实例。 */
export function openPerfWindow(ctx: TestingCtx, sourceId: string): Result<null> {
  ctx.deps.openPerfWindow(sourceId)
  ctx.deps.publish('perf:focus', { sourceId })
  return ok(null)
}
