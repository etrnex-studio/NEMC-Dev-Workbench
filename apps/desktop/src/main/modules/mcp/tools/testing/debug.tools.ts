/** 运行中测试的调试：读日志（完整的会话日志，含模组输出）、执行代码、查看 JSON UI、Native 性能分析。 */
import { z } from 'zod'
import { isOk, mapOk, ok } from '@workbench/shared'
import type { LogChunk, LogSourceView, PerfDataset } from '../../../../../shared/dto/logs'
import { levelsOf } from '../../../../../shared/log-level'
import { defineTool } from '../define'
import { sourceOfSave } from '../views'

const saveId = z
  .string()
  .regex(/^s[0-9a-f]{10}$/)
  .describe('测试存档 ID')

interface LogFilter {
  readonly limit: number
  readonly errorsOnly: boolean
  readonly grep: string
}

function linesOf(chunk: LogChunk, filter: LogFilter) {
  const levels = levelsOf(chunk.lines.map((l) => l.text))
  const needle = filter.grep.toLowerCase()
  const kept = chunk.lines.filter(
    (line, i) =>
      (!filter.errorsOnly || levels[i] === 'error') &&
      (!needle || line.text.toLowerCase().includes(needle))
  )
  return {
    lines: kept.slice(-filter.limit).map((l) => ({ seq: l.seq, text: l.text })),
    omitted: Math.max(0, kept.length - filter.limit)
  }
}

const sourceOf = (s: LogSourceView) => ({
  saveName: s.saveName,
  state: s.state,
  lineCount: s.lineCount,
  errorCount: s.errorCount,
  reentering: s.reentering
})

export const testingLogs = defineTool({
  name: 'testing_logs',
  group: 'testing',
  risk: 'read',
  title: '测试日志',
  description:
    '读取测试存档最近一次运行的游戏日志（工作台跟踪的完整会话日志，包括模组的 print 与 [INFO][Developer] 行，比 MCDK 的 get_latest_logs 全）。用 since 传上次返回的 next 只取新增的行；errorsOnly 只看错误（Traceback 整段算错误）；grep 按文本筛选（不区分大小写）。修改代码前先记下 next，操作后用它取增量。',
  input: {
    saveId,
    since: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe('从这个序号开始（上次返回的 next）；省略时取最近的行'),
    limit: z
      .number()
      .int()
      .min(1)
      .max(1000)
      .default(200)
      .describe('最多返回的行数（取最后的部分）'),
    errorsOnly: z.boolean().default(false),
    grep: z.string().max(200).default('')
  },
  async run(args, ctx) {
    const source = await sourceOfSave(ctx, args.saveId, 'latest')
    if (!isOk(source)) return source
    const chunk = await ctx.call('logs:read', { sourceId: source.value.id, since: args.since ?? 0 })
    if (!isOk(chunk)) return chunk
    return ok({
      source: sourceOf(source.value),
      ...linesOf(chunk.value, args),
      next: chunk.value.next,
      dropped: chunk.value.dropped
    })
  }
})

export const testingExecute = defineTool({
  name: 'testing_execute',
  group: 'testing',
  risk: 'local',
  title: '执行代码',
  description:
    '在运行中的测试游戏里执行 Python 2 代码（MCDK 的 execute_code），返回值或错误说明。适合调用代码里预留的测试函数，并在日志里输出带固定前缀的结构化结果；不要把大量业务判断写在临时代码里。需要实例已进入存档（ready）。',
  input: {
    saveId,
    code: z.string().min(1).max(20_000).describe('要执行的 Python 2 代码'),
    side: z.enum(['client', 'server']).default('client').describe('在客户端还是服务端执行')
  },
  async run(args, ctx) {
    const source = await sourceOfSave(ctx, args.saveId, 'live')
    if (!isOk(source)) return source
    return ctx.call('logs:execute', { sourceId: source.value.id, code: args.code, side: args.side })
  }
})

export const testingJsonUi = defineTool({
  name: 'testing_jsonui',
  group: 'testing',
  risk: 'read',
  title: 'JSON UI 检查',
  description:
    '查看运行中游戏的 JSON UI：不给 screen 时列出当前打开的界面；只给 screen 时列出它的根控件（原版界面的候选根与模组自定义界面，/ 不能作为根）；再给 path 时列出这个控件的子控件（含类型、可见性与子控件数）；同时给 path 与 node=true 时返回这个控件的类型、尺寸位置、布局与文本。逐层展开定位控件。',
  input: {
    saveId,
    screen: z
      .string()
      .regex(/^[^\s#"'\\-][^\s#"'\\]{0,255}$/)
      .optional()
      .describe('界面全名（界面列表中的名称）'),
    path: z
      .string()
      .min(1)
      .max(1024)
      .regex(/^\/[^\s#"'\\]*$/)
      .optional()
      .describe('控件路径，取自根控件或子控件列表的 path'),
    node: z.boolean().default(false).describe('返回控件本身的详情，而不是子控件')
  },
  async run(args, ctx) {
    const source = await sourceOfSave(ctx, args.saveId, 'live')
    if (!isOk(source)) return source
    const sourceId = source.value.id
    if (!args.screen) return ctx.call('logs:jsonui-screens', { sourceId })
    if (!args.path) return ctx.call('logs:jsonui-roots', { sourceId, screen: args.screen })
    const target = { sourceId, screen: args.screen, path: args.path }
    return args.node
      ? ctx.call('logs:jsonui-node', target)
      : ctx.call('logs:jsonui-children', target)
  }
})

export const testingPerfStart = defineTool({
  name: 'testing_perf_start',
  group: 'testing',
  risk: 'local',
  title: '开始性能采集',
  description:
    '对运行中的测试做一次 Native 性能分析采集（引擎的 Tracy 埋点，经 MCDK），返回任务 ID。之后用 testing_perf_result 查进度与结果。采集期间保持游戏在要测量的场景里。',
  input: {
    saveId,
    seconds: z.number().int().min(1).max(300).default(10).describe('采集时长（秒）')
  },
  async run(args, ctx) {
    const source = await sourceOfSave(ctx, args.saveId, 'live')
    if (!isOk(source)) return source
    return ctx.call('perf:start', { sourceId: source.value.id, seconds: args.seconds })
  }
})

const hotspotsOf = (data: PerfDataset, limit: number) => ({
  hotspots: [...data.zones]
    .sort((a, b) => b.self - a.self)
    .slice(0, limit)
    .map((z) => ({
      name: z.name,
      file: z.file,
      line: z.line,
      thread: z.thread,
      calls: z.calls,
      selfMs: z.self / 1e6,
      totalMs: z.total / 1e6,
      maxMs: z.max / 1e6
    })),
  threads: data.threads
})

export const testingPerfResult = defineTool({
  name: 'testing_perf_result',
  group: 'testing',
  risk: 'read',
  title: '性能采集结果',
  description:
    '不给 jobId 时列出这个存档项目里保存的采集记录；给 jobId 时先返回任务状态，完成后返回按自身耗时排序的热点函数（毫秒）与各线程统计。',
  input: {
    saveId,
    jobId: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,64}$/)
      .optional(),
    limit: z.number().int().min(1).max(200).default(30).describe('热点条数')
  },
  async run(args, ctx) {
    const source = await sourceOfSave(ctx, args.saveId, 'latest')
    if (!isOk(source)) return source
    const sourceId = source.value.id
    if (!args.jobId) return ctx.call('perf:results', { sourceId })
    const job = { sourceId, jobId: args.jobId }
    // 实例结束后查不到任务状态，但保存的结果仍可读取
    const status = await ctx.call('perf:status', job)
    if (isOk(status) && status.value.state !== 'completed') return status
    return mapOk(await ctx.call('perf:dataset', job), (data) => ({
      job: isOk(status) ? status.value : null,
      ...hotspotsOf(data, args.limit)
    }))
  }
})
