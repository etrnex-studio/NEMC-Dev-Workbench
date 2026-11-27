/**
 * Tracy Profiler 的管理：版本锁定为 0.11.1（MCDK 的 Native 采集用同一协议），从官方发布页下载，
 * 按固定的 SHA256 校验（这个版本的发布页不给摘要）后解压到 <存储>/toolkits/tracy/<版本>；也可以手动指定。
 */
import { basename, dirname, join } from 'node:path'
import { fail, isOk, mapOk, ok, type Result } from '@workbench/shared'
import type { TracyStatus } from '../../../shared/dto/tracy'
import { installArchive, type ArchiveTools } from '../../infra/archive-install'
import { pathExists } from '../../infra/fs-probe'
import type { DetachedLauncher } from '../../infra/process-runner'
import type { TcpRow } from '../../infra/tcp-table'
import { endpointOf } from './tracy.endpoint'

export const TRACY_VERSION = '0.11.1'
const RELEASE = {
  url: 'https://github.com/wolfpld/tracy/releases/download/v0.11.1/windows-0.11.1.zip',
  sha256: 'e01e73903dd8babb634cb9ae48f3d5b52f3b519cf895548dd06538190554dc8a',
  maxBytes: 16 * 1024 * 1024
} as const
const EXE = 'tracy-profiler.exe'

export interface TracyDeps extends ArchiveTools {
  /** <存储>/toolkits/tracy。 */
  readonly root: () => Promise<string>
  readonly customPath: { get(): Promise<string | null>; set(path: string | null): Promise<void> }
  readonly choose: () => Promise<Result<string>>
  readonly progress: (received: number, total: number) => void
  readonly openPath: (path: string) => Promise<void>
  readonly launch: DetachedLauncher
  /** 本机的 TCP 表，用来找游戏的 Tracy 监听端口。 */
  readonly tcpTable: () => Promise<Result<readonly TcpRow[]>>
}

export interface TracyService {
  status(): Promise<TracyStatus>
  choosePath(): Promise<Result<TracyStatus>>
  resetPath(): Promise<TracyStatus>
  download(): Promise<Result<TracyStatus>>
  openFolder(): Promise<Result<null>>
  /** 启动 Tracy Profiler；给了 .tracy 文件时直接打开它。 */
  open(file: string | null): Promise<Result<null>>
  /** 启动 Tracy Profiler 并实时连接这个游戏进程；返回连接的端口，有多个监听时为 null（在 Tracy 里选）。 */
  connect(pid: number): Promise<Result<{ port: number | null }>>
}

async function statusOf(deps: TracyDeps): Promise<TracyStatus> {
  const customPath = await deps.customPath.get()
  const base = { version: TRACY_VERSION, customPath }
  if (customPath) {
    const usable = basename(customPath).toLowerCase() === EXE && (await pathExists(customPath))
    return { ...base, state: usable ? 'found' : 'invalid', path: customPath, source: 'custom' }
  }
  const downloaded = join(await deps.root(), TRACY_VERSION, EXE)
  return (await pathExists(downloaded))
    ? { ...base, state: 'found', path: downloaded, source: 'downloaded' }
    : { ...base, state: 'missing', path: null, source: null }
}

/** 下载锁定版本并安装到 <存储>/toolkits/tracy/<版本>。 */
async function install(deps: TracyDeps): Promise<Result<null>> {
  const root = await deps.root()
  const installed = await installArchive(deps, {
    ...RELEASE,
    root,
    name: TRACY_VERSION,
    onProgress: deps.progress
  })
  return mapOk(installed, () => null)
}

const MISSING = () =>
  fail('invalid', '还没有可用的 Tracy Profiler，请在设置 › 开发套件中下载', {
    code: 'tracy_missing'
  })

/** 用可用的 tracy-profiler.exe 启动；没有时提示去设置下载。 */
async function start(deps: TracyDeps, args: readonly string[]): Promise<Result<null>> {
  const current = await statusOf(deps)
  if (current.state !== 'found' || !current.path) return MISSING()
  const started = await deps.launch(current.path, [...args], { cwd: dirname(current.path) })
  return started.pid === null
    ? fail('internal', '无法启动 Tracy Profiler', { code: 'tracy_launch_failed' })
    : ok(null)
}

async function connect(deps: TracyDeps, pid: number): Promise<Result<{ port: number | null }>> {
  if ((await statusOf(deps)).state !== 'found') return MISSING()
  const rows = await deps.tcpTable()
  if (!isOk(rows)) return rows
  const port = endpointOf(rows.value, pid)
  if (!isOk(port)) return port
  const args = port.value === null ? [] : ['-a', '127.0.0.1', '-p', String(port.value)]
  const started = await start(deps, args)
  return isOk(started) ? ok({ port: port.value }) : started
}

export function createTracyService(deps: TracyDeps): TracyService {
  return {
    status: () => statusOf(deps),
    async choosePath() {
      const chosen = await deps.choose()
      if (!isOk(chosen)) return chosen
      await deps.customPath.set(chosen.value)
      return ok(await statusOf(deps))
    },
    async resetPath() {
      await deps.customPath.set(null)
      return statusOf(deps)
    },
    async download() {
      const done = await install(deps)
      return isOk(done) ? ok(await statusOf(deps)) : done
    },
    async openFolder() {
      const current = await statusOf(deps)
      if (!current.path) return MISSING()
      await deps.openPath(dirname(current.path))
      return ok(null)
    },
    open: (file) => start(deps, file ? [file] : []),
    connect: (pid) => connect(deps, pid)
  }
}
