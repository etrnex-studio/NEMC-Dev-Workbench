/** 日志窗口的数据：来源列表、按游标读取、历史日志、导出与打开所在目录，以及窗口本身的开关与加宽。 */
import { copyFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type {
  LogChunk,
  LogHistoryEntry,
  LogSourceView,
  LogWaitResult
} from '../../../../shared/dto/logs'
import { openSaves, withSave, type TestingCtx } from '../testing.ctx'
import { stampOf, startedAtOf } from '../testing.ids'
import { listHistory, readHistory } from './logs.files'
import { viewOf, type LogSource } from './logs.registry'

interface LogWaitInput {
  readonly sourceId: string
  readonly pattern: string
  readonly regex: boolean
  readonly since?: number
  readonly timeoutMs: number
}

export interface LogService {
  sources(): LogSourceView[]
  read(sourceId: string, since: number): Result<LogChunk>
  wait(input: LogWaitInput): Promise<Result<LogWaitResult>>
  history(projectId: string): Promise<Result<LogHistoryEntry[]>>
  openHistory(projectId: string, file: string): Promise<Result<LogSourceView>>
  dismiss(sourceId: string): Result<null>
  exportSource(sourceId: string): Promise<Result<{ path: string }>>
  openFolder(sourceId: string): Promise<Result<null>>
  openWindow(sourceId: string | null): Result<null>
  /** 调试面板打开或收起时加宽或收回日志窗口。 */
  debugPanel(open: boolean): Result<{ resized: boolean }>
  /** 左侧来源栏收起或展开时同步窗口最小宽度与窗口宽度。 */
  sider(collapsed: boolean, resize?: boolean): Result<{ resized: boolean }>
  /** 固定或取消固定日志窗口在系统顶层。 */
  pin(pinned: boolean): Result<{ pinned: boolean }>
}

const UNKNOWN = () => fail('invalid', '日志来源不存在', { code: 'unknown_source' })

/** 来源对应的日志文件：实例按开始时间命名，历史日志的 ID 里带着文件名。 */
function fileOf(source: LogSource, logsDir: string): string {
  const name =
    source.kind === 'history' ? source.id.split('/').at(-1) : `${stampOf(source.startedAt)}.log`
  return join(logsDir, name ?? '')
}

async function openHistory(
  ctx: TestingCtx,
  input: { projectId: string; file: string }
): Promise<Result<LogSourceView>> {
  const id = `history:${input.projectId}/${input.file}`
  const existing = ctx.registry.get(id)
  if (existing) return ok(viewOf(existing))
  const [saveId, name] = input.file.split('/')
  return withSave(ctx, saveId ?? '', async (save, { paths }) => {
    if (save.projectId !== input.projectId || !name) return UNKNOWN()
    const path = join(paths.logs(save.projectId, save.id), name)
    const texts = await readHistory(path).catch(() => null)
    if (!texts) return fail('invalid', '这份日志已经不存在', { code: 'log_missing' })
    const project = await ctx.deps.projects.packsOf(save.projectId)
    const source = ctx.registry.addHistory(
      {
        id,
        kind: 'history',
        projectId: save.projectId,
        projectName: isOk(project) ? project.value.name : '',
        saveId: save.id,
        saveName: save.name,
        startedAt: startedAtOf(name)
      },
      texts
    )
    return ok(viewOf(source))
  })
}

const WAIT_POLL_MS = 250

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function matcherOf(pattern: string, regex: boolean): Result<(text: string) => boolean> {
  if (!regex) {
    const needle = pattern.toLowerCase()
    return ok((text) => text.toLowerCase().includes(needle))
  }
  try {
    const re = new RegExp(pattern, 'i')
    return ok((text) => re.test(text))
  } catch {
    return fail('invalid', '正则表达式语法不正确', { code: 'invalid_request' })
  }
}

/** 轮询内存日志缓冲直到命中规则、实例结束或超时。 */
async function waitForLog(ctx: TestingCtx, input: LogWaitInput): Promise<Result<LogWaitResult>> {
  const match = matcherOf(input.pattern, input.regex)
  if (!isOk(match)) return match
  const initial = ctx.registry.read(input.sourceId, input.since ?? Number.MAX_SAFE_INTEGER)
  if (!isOk(initial)) return initial
  let cursor = input.since ?? initial.value.next
  const deadline = Date.now() + input.timeoutMs
  for (;;) {
    const chunk = ctx.registry.read(input.sourceId, cursor)
    if (!isOk(chunk)) return chunk
    cursor = chunk.value.next
    const hit = chunk.value.lines.find((l) => match.value(l.text))
    if (hit) return ok({ matched: true, timedOut: false, ended: false, line: hit, next: cursor })
    const source = ctx.registry.get(input.sourceId)
    if (!source?.live) {
      return ok({ matched: false, timedOut: false, ended: true, line: null, next: cursor })
    }
    const left = deadline - Date.now()
    if (left <= 0) {
      return ok({ matched: false, timedOut: true, ended: false, line: null, next: cursor })
    }
    await sleep(Math.min(WAIT_POLL_MS, left))
    await ctx.registry.tick()
  }
}

/** 来源所在存档的日志目录。 */
async function logsDirOf(ctx: TestingCtx, source: LogSource): Promise<Result<string>> {
  const opened = await openSaves(ctx)
  if (!isOk(opened)) return opened
  return ok(opened.value.paths.logs(source.projectId, source.saveId))
}

export function createLogService(ctx: TestingCtx): LogService {
  const sourceOf = (id: string): Result<LogSource> => {
    const source = ctx.registry.get(id)
    return source ? ok(source) : UNKNOWN()
  }
  return {
    sources: () => ctx.registry.list(),
    read: (id, since) => ctx.registry.read(id, since),
    wait: (input) => waitForLog(ctx, input),
    async history(projectId) {
      const opened = await openSaves(ctx)
      if (!isOk(opened)) return opened
      const saves = (await opened.value.store.read()).saves.filter((s) => s.projectId === projectId)
      return ok(await listHistory(saves, (saveId) => opened.value.paths.logs(projectId, saveId)))
    },
    openHistory: (projectId, file) => openHistory(ctx, { projectId, file }),
    dismiss: (id) => ctx.registry.dismiss(id),
    async exportSource(id) {
      const source = sourceOf(id)
      if (!isOk(source)) return source
      const dir = await logsDirOf(ctx, source.value)
      if (!isOk(dir)) return dir
      const name = `${source.value.saveName}-${stampOf(source.value.startedAt)}.log`
      const target = await ctx.deps.chooseSave(name)
      if (!isOk(target)) return target
      await copyFile(fileOf(source.value, dir.value), target.value)
      return ok({ path: target.value })
    },
    async openFolder(id) {
      const source = sourceOf(id)
      if (!isOk(source)) return source
      const dir = await logsDirOf(ctx, source.value)
      if (!isOk(dir)) return dir
      await ctx.deps.openPath(dir.value)
      return ok(null)
    },
    openWindow(id) {
      ctx.deps.openLogWindow(id)
      if (id) ctx.deps.publish('logs:focus', { sourceId: id })
      return ok(null)
    },
    debugPanel: (open) => ok({ resized: ctx.deps.extendLogWindow(open) }),
    sider: (collapsed, resize) => ok({ resized: ctx.deps.setLogWindowSider(collapsed, resize) }),
    pin: (pinned) => ok({ pinned: ctx.deps.setLogWindowPinned(pinned) })
  }
}
