/**
 * 应用内更新：发现新版本后，用户点了下载才下载；下载后“重启并更新”，或在退出应用时安装。
 * 检查与下载的失败只变成 error 状态并写日志，不弹对话框（发布页不可访问时也一样）。
 */
import { fail, ok, type Failure, type Result } from '@workbench/shared'
import {
  releaseChannelOf,
  type UpdateReleaseMeta,
  type UpdateStatus,
  type UpdateUnsupportedReason
} from '../../../shared/dto/updater'
import type { AppUpdaterPort, FoundUpdate } from '../../infra/app-updater'
import type { Logger } from '../../infra/logger'
import type { PeriodicOutcome, PeriodicTask, PeriodicTaskFactory } from '../../infra/periodic-task'
import { formatReleaseNotes } from './updater.notes'

/** 启动后等一会儿再检查，不和启动时的其他请求抢网络。 */
export const STARTUP_CHECK_DELAY_MS = 10_000
/** 运行期间每隔 10 分钟在后台静默检查一次应用更新。 */
export const PERIODIC_CHECK_INTERVAL_MS = 10 * 60 * 1000

export interface UpdaterDeps {
  /** 可用时为 electron-updater 的适配；不可用（开发模式或不是 Windows）时为原因。 */
  readonly backend:
    { readonly port: AppUpdaterPort } | { readonly unsupported: UpdateUnsupportedReason }
  /** 设置中是否自动检查更新。 */
  readonly autoCheck: () => Promise<boolean>
  /** 设置中是否接收测试版（预发布版本）。 */
  readonly allowPrerelease: () => Promise<boolean>
  /** 状态变化后调用：组合根推送给各窗口。 */
  readonly changed: (status: UpdateStatus) => void
  /** 周期调度工厂：由组合根注入（附带离线/休眠保护与失败退避）。 */
  readonly createPeriodic: PeriodicTaskFactory
  readonly logger: Logger
}

export interface UpdaterService {
  status(): UpdateStatus
  /** 检查中再次调用时等同一次检查；下载中或已下载时不再检查。 */
  check(): Promise<UpdateStatus>
  download(): Promise<Result<UpdateStatus>>
  install(): Result<null>
  /** 启动周期自动检查（首次延时 10 秒，随后每 10 分钟静默检查）。 */
  start(): void
  /** 退出前停止后台定时检查。 */
  dispose(): void
}

interface CheckRunResult {
  readonly status: UpdateStatus
  readonly outcome: PeriodicOutcome
}

/** 可用时的运行状态，由工厂创建并持有。 */
interface Session {
  readonly port: AppUpdaterPort
  readonly deps: UpdaterDeps
  current: UpdateStatus
  checking: Promise<CheckRunResult> | null
  interactiveCheck: boolean
  downloading: Promise<UpdateStatus> | null
  periodic: PeriodicTask | null
  disposed: boolean
}

const NOT_AVAILABLE = (): Failure =>
  fail('invalid', '没有可以下载的更新', { code: 'update_not_available' })
const NOT_DOWNLOADED = (): Failure =>
  fail('invalid', '更新还没有下载完成', { code: 'update_not_downloaded' })

const summary = (error: unknown): string =>
  (error instanceof Error ? error.message : String(error)).split('\n')[0] ?? ''

const isRateLimited = (text: string): boolean => /\b(?:403|429)\b|rate limit/i.test(text)

const clampPercent = (percent: number): number => Math.max(0, Math.min(100, Math.floor(percent)))

function sameUpdateStatus(a: UpdateStatus, b: UpdateStatus): boolean {
  if (a.state !== b.state) return false
  if (a.state === 'available' && b.state === 'available') {
    return (
      a.version === b.version &&
      a.releaseName === b.releaseName &&
      a.releaseDate === b.releaseDate &&
      a.notes === b.notes
    )
  }
  return a.state === 'not-available' && b.state === 'not-available'
}

/** 发布说明整理为 Markdown，并带上标题与发布日期；空字段省略。 */
function metaOf(found: FoundUpdate): UpdateReleaseMeta {
  const releaseName = found.releaseName?.trim() || undefined
  const releaseDate = found.releaseDate?.trim() || undefined
  const notes = formatReleaseNotes(found.notes)
  return {
    version: found.version,
    ...(releaseName ? { releaseName } : {}),
    ...(releaseDate ? { releaseDate } : {}),
    ...(notes ? { notes } : {})
  }
}

function publish(session: Session, next: UpdateStatus): UpdateStatus {
  session.current = next
  session.deps.changed(next)
  return next
}

const isBusyDownload = (session: Session): boolean =>
  session.downloading !== null ||
  session.current.state === 'downloading' ||
  session.current.state === 'downloaded'

const resolveFoundStatus = (found: FoundUpdate | null, allowPrerelease: boolean): UpdateStatus =>
  !found || (!allowPrerelease && releaseChannelOf(found.version) !== 'stable')
    ? { state: 'not-available' }
    : { state: 'available', ...metaOf(found) }

function handleCheckFailure(session: Session, error: unknown): CheckRunResult {
  const msg = summary(error)
  session.deps.logger.warn('updater', `检查更新失败：${msg}`)
  const canPublish = session.interactiveCheck && !session.disposed && !isBusyDownload(session)
  const status = canPublish
    ? publish(session, { state: 'error', code: 'update_check_failed' })
    : session.current
  return { status, outcome: isRateLimited(msg) ? 'rate_limited' : 'error' }
}

async function runCheck(session: Session, silent: boolean): Promise<CheckRunResult> {
  session.interactiveCheck = !silent
  if (!silent) publish(session, { state: 'checking' })
  try {
    const allowPrerelease = await session.deps.allowPrerelease()
    const found = await session.port.check({ allowPrerelease })
    if (session.disposed || isBusyDownload(session)) {
      return { status: session.current, outcome: 'skip' }
    }
    const next = resolveFoundStatus(found, allowPrerelease)
    const shouldPublish = session.interactiveCheck || !sameUpdateStatus(session.current, next)
    return { status: shouldPublish ? publish(session, next) : next, outcome: 'ok' }
  } catch (error) {
    return handleCheckFailure(session, error)
  } finally {
    session.interactiveCheck = false
  }
}

// 进度只在整数百分比变化时推送，避免下载时频繁发事件
async function runDownload(session: Session, meta: UpdateReleaseMeta): Promise<UpdateStatus> {
  let shown = 0
  publish(session, { state: 'downloading', ...meta, percent: 0 })
  try {
    await session.port.download((raw) => {
      const percent = clampPercent(raw)
      if (percent === shown) return
      shown = percent
      publish(session, { state: 'downloading', ...meta, percent })
    })
    session.deps.logger.info('updater', `更新 ${meta.version} 已下载`)
    return publish(session, { state: 'downloaded', ...meta })
  } catch (error) {
    session.deps.logger.warn('updater', `下载更新失败：${summary(error)}`)
    return publish(session, { state: 'error', code: 'update_download_failed' })
  }
}

async function check(session: Session): Promise<UpdateStatus> {
  if (isBusyDownload(session)) return session.current
  if (session.checking) {
    session.interactiveCheck = true
    if (session.current.state !== 'checking') publish(session, { state: 'checking' })
  } else {
    session.checking = runCheck(session, false).finally(() => (session.checking = null))
  }
  const res = await session.checking
  if (res.outcome === 'ok') session.periodic?.noteActivity()
  return res.status
}

async function download(session: Session): Promise<Result<UpdateStatus>> {
  if (session.downloading) return ok(await session.downloading)
  const now = session.current
  if (now.state !== 'available') return NOT_AVAILABLE()
  const { state: _drop, ...meta } = now
  session.downloading = runDownload(session, meta).finally(() => (session.downloading = null))
  return ok(await session.downloading)
}

function install(session: Session): Result<null> {
  const now = session.current
  if (now.state !== 'downloaded') return NOT_DOWNLOADED()
  session.deps.logger.info('updater', `退出并安装 ${now.version}`)
  session.port.install()
  return ok(null)
}

async function autoCheckTick(session: Session): Promise<PeriodicOutcome> {
  if (session.disposed || session.checking || isBusyDownload(session)) return 'skip'
  try {
    if (!(await session.deps.autoCheck())) return 'skip'
    if (session.disposed || session.checking || isBusyDownload(session)) return 'skip'
    session.checking = runCheck(session, true).finally(() => (session.checking = null))
    return (await session.checking).outcome
  } catch (error) {
    session.deps.logger.warn('updater', `自动检查更新失败：${summary(error)}`)
    return 'error'
  }
}

/** 不可用时：状态固定为 unsupported，其他操作都不做。 */
function unsupportedService(reason: UpdateUnsupportedReason): UpdaterService {
  const status: UpdateStatus = { state: 'unsupported', reason }
  return {
    status: () => status,
    check: async () => status,
    download: async () => NOT_AVAILABLE(),
    install: NOT_DOWNLOADED,
    start: () => undefined,
    dispose: () => undefined
  }
}

export function createUpdaterService(deps: UpdaterDeps): UpdaterService {
  const { backend } = deps
  if (!('port' in backend)) return unsupportedService(backend.unsupported)
  const session: Session = {
    port: backend.port,
    deps,
    current: { state: 'idle' },
    checking: null,
    interactiveCheck: false,
    downloading: null,
    periodic: null,
    disposed: false
  }
  session.periodic = deps.createPeriodic({
    initialDelayMs: STARTUP_CHECK_DELAY_MS,
    intervalMs: PERIODIC_CHECK_INTERVAL_MS,
    run: () => autoCheckTick(session)
  })
  return {
    status: () => session.current,
    check: () => check(session),
    download: () => download(session),
    install: () => install(session),
    start: () => session.periodic?.start(),
    dispose: () => {
      session.disposed = true
      session.periodic?.dispose()
    }
  }
}
