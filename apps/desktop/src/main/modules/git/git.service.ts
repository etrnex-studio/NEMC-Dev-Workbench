import { join } from 'node:path'
import { fail, isOk, type Result, compareVersions } from '@workbench/shared'
import type { GitSource, GitStatus } from '../../../shared/dto/vcs'
import type { ExecutableFinder, HostInfo } from '../../infra/executables'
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
}

export interface GitService {
  detect(): Promise<GitStatus>
  resetPath(): Promise<GitStatus>
  choosePath(): Promise<Result<GitStatus>>
  /** 绑定到当前可用 Git 的仓库操作；没有可用的 Git（缺失、版本过低、路径无效）时为 null。 */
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

export function createGitService(deps: GitDeps): GitService {
  const { run } = deps

  async function status(path: string, source: GitSource, customPath: string | null) {
    const found = await probeVersion(run, path)
    if (!found) return invalid(path, customPath)
    const state = compareVersions(found, MINIMUM_GIT) < 0 ? 'outdated' : 'found'
    return {
      ...base(customPath),
      state,
      path,
      source,
      version: found,
      identity: await readIdentity(run, path)
    } as const
  }

  async function auto(customPath: null): Promise<GitStatus> {
    const dirs = commonDirs(deps.host)
    for (const candidate of await deps.find('git', dirs)) {
      const source: GitSource = dirs.some((d) => candidate.startsWith(d)) ? 'common' : 'path'
      const result = await status(candidate, source, customPath)
      if (result.state !== 'invalid') return result
    }
    return { ...base(customPath), state: 'missing' }
  }

  async function detect(): Promise<GitStatus> {
    const custom = await deps.customPath.get()
    return custom ? status(custom, 'custom', custom) : auto(null)
  }

  return {
    detect,
    async resetPath() {
      await deps.customPath.set(null)
      return detect()
    },
    async choosePath() {
      const chosen = await deps.choose()
      if (!isOk(chosen)) return chosen
      if (!(await probeVersion(run, chosen.value))) {
        return fail('invalid', '所选文件不是可以运行的 Git', { code: 'git_invalid' })
      }
      await deps.customPath.set(chosen.value)
      return { kind: 'ok', value: await detect() }
    },
    async repo() {
      const current = await detect()
      return current.state === 'found' && current.path
        ? createRepoOps(run, current.path, deps.stream)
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

function invalid(path: string, customPath: string | null): GitStatus {
  return { ...base(customPath), state: 'invalid', path, source: customPath ? 'custom' : null }
}
