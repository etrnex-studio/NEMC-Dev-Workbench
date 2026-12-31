import { join } from 'node:path'
import { fail, isOk, type Result, compareVersions } from '@workbench/shared'
import type { GitSource, GitStatus } from '../../../shared/dto/vcs'
import type { ExecutableFinder, HostInfo } from '../../infra/executables'
import { pathExists } from '../../infra/fs-probe'
import type { ProcessRunner, StreamingRunner } from '../../infra/process-runner'
import { createRepoOps, type RepoOps } from './git.repo'
import { parseGitVersion } from './git.version'

/** `git init -b` 需要 2.28，推送时经环境变量传入请求头（GIT_CONFIG_*）需要 2.31（ADR-0015）。 */
const MINIMUM_GIT = '2.31.0'
/** 更早的版本有已公开的克隆相关漏洞（如 CVE-2024-32002），建议升级。 */
const RECOMMENDED_GIT = '2.45.1'

export interface GitDeps {
  readonly run: ProcessRunner
  /** 克隆等长时间命令：逐行回报输出，可以取消。 */
  readonly stream: StreamingRunner
  readonly find: ExecutableFinder
  readonly host: HostInfo
  /** 设置中手动指定的路径。 */
  readonly customPath: { get(): Promise<string | null>; set(path: string | null): Promise<void> }
  /** 经系统对话框选择可执行文件。 */
  readonly choose: () => Promise<Result<string>>
  /** 可选路径存在性校验（默认使用 pathExists，便于单元测试注入）。 */
  readonly pathExists?: (path: string) => Promise<boolean>
}

export interface GitService {
  /** 探测系统 Git 与全局身份；默认复用会话缓存与进行中任务，forceRefresh 时强制重新探测。 */
  detect(options?: { readonly forceRefresh?: boolean }): Promise<GitStatus>
  resetPath(): Promise<GitStatus>
  choosePath(): Promise<Result<GitStatus>>
  /** 绑定到当前可用 Git 的仓库操作（只校验路径与版本，不读取全局身份）；不可用时为 null。 */
  repo(): Promise<RepoOps | null>
}

/** 常见安装位置；macOS 的 /usr/bin/git 可能是命令行工具占位程序，不自动使用。 */
export function commonDirs({ platform, env }: HostInfo): string[] {
  if (platform === 'win32') {
    return [
      env['ProgramFiles'] && join(env['ProgramFiles'], 'Git', 'cmd'),
      env['ProgramW6432'] && join(env['ProgramW6432'], 'Git', 'cmd'),
      env['LOCALAPPDATA'] && join(env['LOCALAPPDATA'], 'Programs', 'Git', 'cmd')
    ].filter((d): d is string => Boolean(d))
  }
  return platform === 'darwin'
    ? ['/opt/homebrew/bin', '/usr/local/bin']
    : ['/usr/bin', '/usr/local/bin']
}

const NO_IDENTITY = { name: '', email: '' }

/** 仅含可执行文件与版本信息的轻量结果，供 repo() 与 detect() 共享。 */
interface ResolvedGit {
  readonly state: GitStatus['state']
  readonly path: string | null
  readonly source: GitSource | null
  readonly version: string | null
  readonly customPath: string | null
}

async function probeVersion(run: ProcessRunner, path: string): Promise<string | null> {
  const result = await run(path, ['--version'], { timeoutMs: 8000 })
  return result.code === 0 ? parseGitVersion(result.stdout) : null
}

async function readIdentity(run: ProcessRunner, path: string): Promise<GitStatus['identity']> {
  const read = async (key: string) => {
    const result = await run(path, ['config', '--global', '--get', key], { timeoutMs: 5000 })
    return result.code === 0 ? result.stdout.trim() : ''
  }
  const [name, email] = await Promise.all([read('user.name'), read('user.email')])
  return { name, email }
}

function toStatus(resolved: ResolvedGit, identity: GitStatus['identity']): GitStatus {
  return {
    ...base(resolved.customPath),
    state: resolved.state,
    path: resolved.path,
    source: resolved.source,
    version: resolved.version,
    identity
  }
}

async function resolveGitPath(
  run: ProcessRunner,
  target: { readonly path: string; readonly source: GitSource; readonly customPath: string | null }
): Promise<ResolvedGit> {
  const { path, source, customPath } = target
  const found = await probeVersion(run, path)
  if (!found) {
    return {
      state: 'invalid',
      path,
      source: customPath ? 'custom' : null,
      version: null,
      customPath
    }
  }
  const state = compareVersions(found, MINIMUM_GIT) < 0 ? 'outdated' : 'found'
  return { state, path, source, version: found, customPath }
}

async function resolveGitAuto(deps: GitDeps): Promise<ResolvedGit> {
  const dirs = commonDirs(deps.host)
  for (const candidate of await deps.find('git', dirs)) {
    const source: GitSource = dirs.some((d) => candidate.startsWith(d)) ? 'common' : 'path'
    const result = await resolveGitPath(deps.run, { path: candidate, source, customPath: null })
    if (result.state !== 'invalid') return result
  }
  return { state: 'missing', path: null, source: null, version: null, customPath: null }
}

async function probeExecutable(deps: GitDeps): Promise<ResolvedGit> {
  const custom = await deps.customPath.get()
  return custom
    ? resolveGitPath(deps.run, { path: custom, source: 'custom', customPath: custom })
    : resolveGitAuto(deps)
}

interface GitCacheState {
  readonly checkExists: (path: string) => Promise<boolean>
  resolvedCache: ResolvedGit | null
  resolvedInflight: Promise<ResolvedGit> | null
  statusCache: GitStatus | null
  statusInflight: Promise<GitStatus> | null
  generation: number
}

function invalidateCache(state: GitCacheState): void {
  state.generation += 1
  state.resolvedCache = null
  state.resolvedInflight = null
  state.statusCache = null
  state.statusInflight = null
}

function isEntryValid(
  entry: { readonly state: GitStatus['state']; readonly path: string | null },
  checkExists: (path: string) => Promise<boolean>
): Promise<boolean> {
  if (!entry.path || entry.state === 'invalid') return Promise.resolve(true)
  return checkExists(entry.path)
}

async function getExecutable(deps: GitDeps, state: GitCacheState): Promise<ResolvedGit> {
  const snapshot = state.resolvedCache
  if (snapshot) {
    if (await isEntryValid(snapshot, state.checkExists)) return snapshot
    if (state.resolvedCache === snapshot) invalidateCache(state)
  }
  if (state.resolvedInflight) return state.resolvedInflight

  const myGen = state.generation
  const task = probeExecutable(deps)
    .then((result) => {
      if (myGen === state.generation) state.resolvedCache = result
      return result
    })
    .finally(() => {
      if (state.resolvedInflight === task) state.resolvedInflight = null
    })
  state.resolvedInflight = task
  return task
}

async function getFullStatus(
  deps: GitDeps,
  state: GitCacheState,
  forceRefresh: boolean
): Promise<GitStatus> {
  if (!forceRefresh) {
    const snapshot = state.statusCache
    if (snapshot) {
      if (await isEntryValid(snapshot, state.checkExists)) return snapshot
      if (state.statusCache === snapshot) invalidateCache(state)
    }
    if (state.statusInflight) return state.statusInflight
  }

  if (forceRefresh) invalidateCache(state)
  const myGen = state.generation
  const task = (async (): Promise<GitStatus> => {
    const resolved = await getExecutable(deps, state)
    const identity =
      resolved.path && (resolved.state === 'found' || resolved.state === 'outdated')
        ? await readIdentity(deps.run, resolved.path)
        : NO_IDENTITY
    const full = toStatus(resolved, identity)
    if (myGen === state.generation) state.statusCache = full
    return full
  })().finally(() => {
    if (state.statusInflight === task) state.statusInflight = null
  })
  state.statusInflight = task
  return task
}

export function createGitService(deps: GitDeps): GitService {
  const state: GitCacheState = {
    checkExists: deps.pathExists ?? pathExists,
    resolvedCache: null,
    resolvedInflight: null,
    statusCache: null,
    statusInflight: null,
    generation: 0
  }

  const detect = (options?: { readonly forceRefresh?: boolean }) =>
    getFullStatus(deps, state, options?.forceRefresh === true)

  return {
    detect,
    async resetPath() {
      await deps.customPath.set(null)
      return detect({ forceRefresh: true })
    },
    async choosePath() {
      const chosen = await deps.choose()
      if (!isOk(chosen)) return chosen
      const found = await probeVersion(deps.run, chosen.value)
      if (!found) {
        return fail('invalid', '所选文件不是可以运行的 Git', { code: 'git_invalid' })
      }
      await deps.customPath.set(chosen.value)
      invalidateCache(state)
      const myGen = state.generation
      const resolved: ResolvedGit = {
        state: compareVersions(found, MINIMUM_GIT) < 0 ? 'outdated' : 'found',
        path: chosen.value,
        source: 'custom',
        version: found,
        customPath: chosen.value
      }
      state.resolvedCache = resolved
      const full = toStatus(resolved, await readIdentity(deps.run, chosen.value))
      if (myGen === state.generation) state.statusCache = full
      return { kind: 'ok', value: full }
    },
    async repo() {
      const current = await getExecutable(deps, state)
      return current.state === 'found' && current.path
        ? createRepoOps(deps.run, current.path, deps.stream)
        : null
    }
  }
}

function base(customPath: string | null): Omit<GitStatus, 'state'> {
  return {
    path: null,
    source: null,
    version: null,
    minimumVersion: MINIMUM_GIT,
    recommendedVersion: RECOMMENDED_GIT,
    identity: NO_IDENTITY,
    customPath
  }
}
