/** MCDK 的发现、版本检查与下载（ADR-0019）；结果缓存，设置变化或重新检测时刷新。 */
import { basename, dirname, join } from 'node:path'
import { fail, isOk, ok, type Result, compareVersions } from '@workbench/shared'
import type {
  McdkCliResult,
  McdkDownloadResult,
  McdkStatus,
  McdkUpdate
} from '../../../shared/dto/mcdk'
import type { FileDownloader } from '../../infra/download-file'
import type { ExecutableFinder, HostInfo } from '../../infra/executables'
import type { ProcessRunner } from '../../infra/process-runner'
import type { PublicFetch } from '../../infra/public-fetch'
import { createMcdkCli, runMcdkCli, type McdkCli } from './mcdk.cli'
import {
  fromCommonDirs,
  fromDownloads,
  fromEnv,
  fromPath,
  scanCommon,
  type Candidate
} from './mcdk.locate'
import { probeMcdk } from './mcdk.probe'
import { installLatest, latestRelease } from './mcdk.release'
import { MINIMUM_MCDK, versionOfTag } from './mcdk.version'
import { pathExists } from '../../infra/fs-probe'

export interface McdkDeps {
  readonly run: ProcessRunner
  readonly find: ExecutableFinder
  readonly host: HostInfo
  readonly customPath: { get(): Promise<string | null>; set(path: string | null): Promise<void> }
  readonly choose: () => Promise<Result<string>>
  /** <存储>/toolkits/MCDevTool：下载的版本按标签分目录；存储位置可以改，所以每次取。 */
  readonly toolsRoot: () => Promise<string>
  readonly fetchJson: PublicFetch
  readonly download: FileDownloader
  readonly extract: (zip: string, dest: string) => Promise<Result<number>>
  readonly progress: (received: number, total: number) => void
  readonly openPath: (path: string) => Promise<void>
}

export interface McdkService {
  status(): Promise<McdkStatus>
  /** 重新查找，包括扫描常见位置。 */
  detect(): Promise<McdkStatus>
  choosePath(): Promise<Result<McdkStatus>>
  resetPath(): Promise<McdkStatus>
  download(): Promise<Result<McdkDownloadResult>>
  /** 发布页上有没有更新的版本；每次运行应用只查一次。 */
  update(): Promise<Result<McdkUpdate>>
  openFolder(): Promise<Result<null>>
  /** 可用的命令行；没有可用的 MCDK 或版本过低时失败。 */
  cli(): Promise<Result<McdkCli>>
  /** 离箱运行 mcdk 命令行（拒绝 dc_* 参数）。 */
  execCli(input: {
    args: readonly string[]
    cwd?: string | null
    timeoutMs?: number
  }): Promise<Result<McdkCliResult>>
}

const usable = (s: McdkStatus): boolean => s.state === 'found' || s.state === 'unknown'

/** 当前版本：读得出的版本号；读不出时取工作台下载目录的标签（toolkits/MCDevTool/<标签>/mcdk.exe）。 */
const currentVersion = (s: McdkStatus): string | null =>
  s.version ??
  (s.source === 'downloaded' && s.path ? versionOfTag(basename(dirname(s.path))) : null)

async function checkUpdate(deps: McdkDeps, status: McdkStatus): Promise<Result<McdkUpdate>> {
  const release = await latestRelease(deps)
  if (!isOk(release)) return release
  const latest = versionOfTag(release.value.tag) ?? release.value.tag
  const current = currentVersion(status)
  return ok({ latest, current, newer: current ? compareVersions(latest, current) > 0 : null })
}

/** 状态排序：可用的在前，版本高的在前。 */
const better = (a: McdkStatus, b: McdkStatus): number =>
  Number(usable(b)) - Number(usable(a)) || compareVersions(b.version ?? '0', a.version ?? '0')

async function statusOf(
  deps: McdkDeps,
  c: Candidate,
  customPath: string | null
): Promise<McdkStatus> {
  const probe = await probeMcdk(deps.run, c.path)
  return { ...probe, path: c.path, source: c.source, minimumVersion: MINIMUM_MCDK, customPath }
}

const MISSING: McdkStatus = {
  state: 'missing',
  path: null,
  source: null,
  version: null,
  minimumVersion: MINIMUM_MCDK,
  customPath: null,
  lane: false,
  profiler: false
}

/** 依次尝试快速来源（含常见安装目录直查），第一个可用的即采用；scan 为 true 时都不可用再扫描常见位置。 */
async function auto(deps: McdkDeps, scan: boolean): Promise<McdkStatus> {
  const quick = [
    fromEnv(deps.host),
    fromPath(deps.find),
    fromDownloads(await deps.toolsRoot()),
    fromCommonDirs(deps.host)
  ]
  const found: McdkStatus[] = []
  const seen = new Set<string>()
  for (const candidate of await Promise.all(quick)) {
    if (!candidate) continue
    const key = candidate.path.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    const status = await statusOf(deps, candidate, null)
    if (usable(status)) return status
    found.push(status)
  }
  if (scan) {
    for (const path of await scanCommon(deps.host)) {
      const key = path.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      found.push(await statusOf(deps, { path, source: 'scanned' }, null))
    }
  }
  return found.sort(better)[0] ?? MISSING
}

const NO_MCDK = () =>
  fail('invalid', '没有可用的 MCDK，请在设置中检测或下载', { code: 'mcdk_missing' })

/** 解析可用的 mcdk.exe 路径；版本过低或不可用时失败。 */
function exeOf(current: McdkStatus): Result<string> {
  if (current.state === 'outdated') {
    return fail('invalid', `MCDK 版本过低，需要 ${MINIMUM_MCDK} 或更高`, {
      code: 'mcdk_outdated',
      params: { minimum: MINIMUM_MCDK }
    })
  }
  if (!usable(current) || !current.path) return NO_MCDK()
  return ok(current.path)
}

/** 可用于开发测试的命令行；版本过低或不可用时失败。 */
function cliOf(current: McdkStatus, run: ProcessRunner): Result<McdkCli> {
  const exe = exeOf(current)
  return isOk(exe) ? ok(createMcdkCli(exe.value, run)) : exe
}

async function probeCurrent(deps: McdkDeps, scan: boolean): Promise<McdkStatus> {
  const customPath = await deps.customPath.get()
  return customPath
    ? statusOf(deps, { path: customPath, source: 'custom' }, customPath)
    : auto(deps, scan)
}

interface McdkCacheState {
  cache: McdkStatus | null
  inflight: Promise<McdkStatus> | null
  generation: number
}

function runMcdkCompute(deps: McdkDeps, state: McdkCacheState, scan: boolean): Promise<McdkStatus> {
  const myGen = ++state.generation
  const task = probeCurrent(deps, scan)
    .then((result) => {
      if (myGen === state.generation) state.cache = result
      return result
    })
    .finally(() => {
      if (state.inflight === task) state.inflight = null
    })
  state.inflight = task
  return task
}

export function createMcdkService(deps: McdkDeps): McdkService {
  const state: McdkCacheState = { cache: null, inflight: null, generation: 0 }
  /** 本次运行查过的更新；失败或重新下载后再查。 */
  let updateCheck: Promise<Result<McdkUpdate>> | null = null
  const compute = (scan: boolean) => runMcdkCompute(deps, state, scan)

  /** 缓存的路径不存在了（存储位置迁移、手动删除）时重新查找；并发调用复用同一进行中任务。 */
  const status = async (): Promise<McdkStatus> => {
    const snapshot = state.cache
    if (snapshot) {
      if (!snapshot.path || (await pathExists(snapshot.path))) return snapshot
      if (state.cache === snapshot) state.cache = null
    }
    return state.inflight ?? compute(true)
  }

  return {
    status,
    detect: () => compute(true),
    async choosePath() {
      const chosen = await deps.choose()
      if (!isOk(chosen)) return chosen
      await deps.customPath.set(chosen.value)
      return ok(await compute(false))
    },
    async resetPath() {
      await deps.customPath.set(null)
      return compute(true)
    },
    async download() {
      const tag = await installLatest({ ...deps, root: await deps.toolsRoot() }, deps.progress)
      if (!isOk(tag)) return tag
      updateCheck = null
      return ok({ tag: tag.value, status: await compute(false) })
    },
    update() {
      updateCheck ??= status()
        .then((s) => checkUpdate(deps, s))
        .then((r) => (isOk(r) ? r : ((updateCheck = null), r)))
      return updateCheck
    },
    async openFolder() {
      const current = await status()
      if (!current.path) return NO_MCDK()
      await deps.openPath(join(current.path, '..'))
      return ok(null)
    },
    cli: async () => cliOf(await status(), deps.run),
    async execCli(input) {
      const exe = exeOf(await status())
      return isOk(exe) ? runMcdkCli(exe.value, deps.run, input) : exe
    }
  }
}
