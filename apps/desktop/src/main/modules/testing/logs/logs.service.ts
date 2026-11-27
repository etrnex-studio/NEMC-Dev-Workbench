/** 日志窗口的数据：来源列表、按游标读取、历史日志、导出与打开所在目录，以及窗口本身的开关与加宽。 */
import { copyFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { LogChunk, LogHistoryEntry, LogSourceView } from '../../../../shared/dto/logs'
import { openSaves, withSave, type TestingCtx } from '../testing.ctx'
import { stampOf, startedAtOf } from '../testing.ids'
import { listHistory, readHistory } from './logs.files'
import { viewOf, type LogSource } from './logs.registry'

export interface LogService {
  sources(): LogSourceView[]
  read(sourceId: string, since: number): Result<LogChunk>
  history(projectId: string): Promise<Result<LogHistoryEntry[]>>
  openHistory(projectId: string, file: string): Promise<Result<LogSourceView>>
  dismiss(sourceId: string): Result<null>
  exportSource(sourceId: string): Promise<Result<{ path: string }>>
  openFolder(sourceId: string): Promise<Result<null>>
  openWindow(sourceId: string | null): Result<null>
  /** 调试面板打开或收起时加宽或收回日志窗口。 */
  debugPanel(open: boolean): Result<{ resized: boolean }>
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
    debugPanel: (open) => ok({ resized: ctx.deps.extendLogWindow(open) })
  }
}
