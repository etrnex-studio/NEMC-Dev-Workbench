import { fail, ok, type Result } from '@workbench/shared'
import type { ProcessResult, ProcessRunner, StreamingRunner } from '../../infra/process-runner'

/** 仓库状态：不是仓库时 isRepo 为 false，其余字段为空。 */
export interface RepoStatus {
  readonly isRepo: boolean
  readonly branch: string | null
  /** 未提交的改动（含未跟踪文件）数。 */
  readonly changes: number
  readonly ahead: number
  readonly behind: number
  readonly hasCommits: boolean
  /** origin 的地址；没有远程时为 null。 */
  readonly remote: string | null
  /** 仓库根目录（git rev-parse --show-toplevel，正斜杠）。 */
  readonly root: string | null
  readonly lastCommit: {
    readonly hash: string
    readonly subject: string
    readonly at: number
  } | null
  /** 目录内未提交的改动，最多 MAX_FILES 条。 */
  readonly files: readonly RepoFileChange[]
}

interface RepoFileChange {
  readonly status: string
  readonly path: string
}

const MAX_FILES = 50
const NOT_REPO: RepoStatus = {
  isRepo: false,
  branch: null,
  changes: 0,
  ahead: 0,
  behind: 0,
  hasCommits: false,
  remote: null,
  root: null,
  lastCommit: null,
  files: []
}

/** 仓库操作；git 为可执行文件路径，没有可用的 Git 时由调用方提前拒绝。 */
export interface RepoOps {
  status(dir: string): Promise<Result<RepoStatus>>
  init(dir: string): Promise<Result<null>>
  commitAll(dir: string, message: string): Promise<Result<null>>
  setRemote(dir: string, url: string): Promise<Result<null>>
  /** 移除 origin；本来就没有时也算成功。 */
  removeRemote(dir: string): Promise<Result<null>>
  /** 推送当前分支并设为上游；token 只经环境变量交给本次命令。 */
  push(dir: string, token: string | null): Promise<Result<null>>
  /** 克隆；onProgress 回报阶段与百分比，signal 中止时结束 git 进程。 */
  clone(options: CloneOptions): Promise<Result<null>>
}

const LONG = 10 * 60_000
// 不弹出凭据输入（含 Git Credential Manager 的登录窗口），不使用分页器
const QUIET = { GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_PAGER: 'cat', LC_ALL: 'C' }
// 克隆大的仓库可能需要很久；界面可以随时取消
const CLONE_TIMEOUT = 60 * 60_000

type ClonePhase = 'counting' | 'compressing' | 'receiving' | 'resolving' | 'checkout' | 'other'

export interface CloneProgress {
  readonly phase: ClonePhase
  readonly percent: number
}

interface CloneOptions {
  readonly url: string
  readonly dest: string
  readonly token: string | null
  readonly onProgress?: (progress: CloneProgress) => void
  readonly signal?: AbortSignal
}

const PHASES: Readonly<Record<string, ClonePhase>> = {
  'counting objects': 'counting',
  'compressing objects': 'compressing',
  'receiving objects': 'receiving',
  'resolving deltas': 'resolving',
  'updating files': 'checkout'
}

/** `git clone --progress` 的一行，例如 “Receiving objects:  45% (12/27)”。 */
export function parseCloneProgress(line: string): CloneProgress | null {
  const match = /^(?:remote:\s*)?([A-Za-z ]+):\s+(\d{1,3})%/.exec(line.trim())
  if (!match) return null
  const phase = PHASES[(match[1] ?? '').trim().toLowerCase()] ?? 'other'
  return { phase, percent: Math.min(100, Number(match[2])) }
}

/** 令牌经 GIT_CONFIG_* 环境变量（Git 2.31+）作为本次命令的请求头，不出现在命令行参数与配置文件中。 */
export function tokenEnv(token: string | null): Record<string, string> {
  if (!token) return {}
  const basic = Buffer.from(`x-access-token:${token}`).toString('base64')
  return {
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'http.https://github.com/.extraheader',
    GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${basic}`
  }
}

/** 把常见的失败输出转成用户能看懂的说明；其余原样截取。 */
export function gitFailure(result: ProcessResult): Result<never> {
  const text = `${result.stderr}\n${result.stdout}`
  if (result.error === 'timeout') return fail('unknown', 'Git 命令超时', { code: 'git_timeout' })
  if (/tell me who you are|user\.email/i.test(text)) {
    return fail('invalid', '没有设置 Git 提交身份（user.name 与 user.email）', {
      code: 'git_identity'
    })
  }
  if (/nothing (to|added to) commit/i.test(text))
    return fail('invalid', '没有需要提交的改动', { code: 'git_clean' })
  if (/authentication failed|could not read username|403/i.test(text)) {
    return fail('unauthenticated', 'GitHub 拒绝了推送，请检查登录状态与仓库权限', {
      code: 'git_auth'
    })
  }
  const line = text.split(/\r?\n/).find((l) => /^(fatal|error):/i.test(l.trim())) ?? text.trim()
  return fail('rejected', line.slice(0, 300) || 'Git 命令失败', { code: 'git_failed' })
}

/** porcelain v2 的一条改动：普通（1）、重命名（2）、冲突（u）与未跟踪（?）。 */
function parseChange(line: string): RepoFileChange | null {
  if (line.startsWith('? ')) return { status: '??', path: line.slice(2) }
  const fields = line.split(' ')
  const kind = fields[0]
  // 路径前的固定字段数：普通 8 个，重命名 9 个，冲突 10 个
  const skip = kind === '1' ? 8 : kind === '2' ? 9 : kind === 'u' ? 10 : -1
  if (skip < 0 || fields.length <= skip) return null
  const xy = (fields[1] ?? '..').replace(/\./g, '')
  const path = fields.slice(skip).join(' ').split('\t')[0] ?? ''
  return { status: kind === 'u' ? 'U' : (xy[0] ?? 'M'), path }
}

type ParsedStatus = Omit<RepoStatus, 'isRepo' | 'remote' | 'root' | 'lastCommit'>

interface BranchHead {
  branch: string | null
  ahead: number
  behind: number
  hasCommits: boolean
}

/** `# branch.*` 头部行。 */
function applyHeader(head: BranchHead, line: string): void {
  if (line.startsWith('# branch.oid ')) head.hasCommits = !line.endsWith('(initial)')
  else if (line.startsWith('# branch.head ')) {
    const name = line.slice('# branch.head '.length)
    head.branch = name === '(detached)' ? null : name
  } else if (line.startsWith('# branch.ab ')) {
    const match = /\+(\d+) -(\d+)/.exec(line)
    head.ahead = Number(match?.[1] ?? 0)
    head.behind = Number(match?.[2] ?? 0)
  }
}

/** `git status --porcelain=v2 --branch` 的解析；忽略的文件（!）不计入改动。 */
export function parseStatus(output: string): ParsedStatus {
  const head: BranchHead = { branch: null, ahead: 0, behind: 0, hasCommits: true }
  const files: RepoFileChange[] = []
  let changes = 0
  for (const line of output.split(/\r?\n/)) {
    if (line.startsWith('#')) applyHeader(head, line)
    else if (line && !line.startsWith('! ')) {
      changes += 1
      const change = files.length < MAX_FILES ? parseChange(line) : null
      if (change) files.push(change)
    }
  }
  return { ...head, changes, files }
}

/** 最近一次提交：哈希、时间与完整说明，说明放在最后。 */
const LAST_COMMIT_FORMAT = '--format=%H%x00%ct%x00%B'

/** 说明只取第一个非空行：%s 会把第一段里紧挨着的几行拼成一行。 */
export function parseLastCommit(output: string): RepoStatus['lastCommit'] {
  const [hash, at, body = ''] = output.replace(/^\s+/, '').split('\0')
  if (!hash || !at) return null
  const subject = body.split(/\r?\n/).find((line) => line.trim()) ?? ''
  return { hash, subject: subject.trim(), at: Number(at) * 1000 }
}

type Exec = (
  dir: string,
  args: string[],
  extra?: { timeoutMs?: number; env?: Record<string, string> }
) => Promise<ProcessResult>

const STATUS_ARGS = ['-c', 'core.quotepath=false', 'status', '--porcelain=v2', '--branch']

/** 仓库状态；只统计目录内的改动（项目可能位于上层仓库中）。 */
async function readStatus(exec: Exec, dir: string): Promise<Result<RepoStatus>> {
  const top = await exec(dir, ['rev-parse', '--show-toplevel'])
  if (top.code !== 0 || !top.stdout.trim()) return ok(NOT_REPO)
  const [status, remote, log] = await Promise.all([
    exec(dir, [...STATUS_ARGS, '--', '.']),
    exec(dir, ['remote', 'get-url', 'origin']),
    exec(dir, ['log', '-1', LAST_COMMIT_FORMAT])
  ])
  if (status.code !== 0) return gitFailure(status)
  const url = remote.code === 0 ? remote.stdout.trim() : ''
  return ok({
    isRepo: true,
    ...parseStatus(status.stdout),
    remote: url || null,
    root: top.stdout.trim(),
    lastCommit: log.code === 0 ? parseLastCommit(log.stdout) : null
  })
}

export function createRepoOps(run: ProcessRunner, git: string, stream: StreamingRunner): RepoOps {
  const exec: Exec = (dir, args, extra = {}) =>
    run(git, ['-C', dir, ...args], {
      timeoutMs: extra.timeoutMs ?? 30_000,
      env: { ...QUIET, ...extra.env }
    })
  const done = (r: ProcessResult): Result<null> => (r.code === 0 ? ok(null) : gitFailure(r))

  return {
    status: (dir) => readStatus(exec, dir),
    init: async (dir) => done(await exec(dir, ['init', '-b', 'main'])),
    // 只提交目录内的改动：项目位于上层仓库中时不会带上仓库里的其他文件
    async commitAll(dir, message) {
      const added = await exec(dir, ['add', '-A', '--', '.'])
      if (added.code !== 0) return gitFailure(added)
      return done(await exec(dir, ['commit', '-m', message, '--', '.']))
    },
    async setRemote(dir, url) {
      // 以 - 开头的地址会被 git 当成选项
      if (url.startsWith('-'))
        return fail('invalid', '远程地址不能以 - 开头', { code: 'bad_remote' })
      const existing = await exec(dir, ['remote', 'get-url', 'origin'])
      const args =
        existing.code === 0
          ? ['remote', 'set-url', 'origin', url]
          : ['remote', 'add', 'origin', url]
      return done(await exec(dir, args))
    },
    async removeRemote(dir) {
      const existing = await exec(dir, ['remote', 'get-url', 'origin'])
      return existing.code === 0 ? done(await exec(dir, ['remote', 'remove', 'origin'])) : ok(null)
    },
    push: async (dir, token) =>
      done(
        await exec(dir, ['push', '-u', 'origin', 'HEAD'], { timeoutMs: LONG, env: tokenEnv(token) })
      ),
    async clone({ url, dest, token, onProgress, signal }) {
      const result = await stream(git, ['clone', '--progress', '--', url, dest], {
        timeoutMs: CLONE_TIMEOUT,
        env: { ...QUIET, ...tokenEnv(token) },
        signal,
        onOutput: (line) => {
          const progress = parseCloneProgress(line)
          if (progress) onProgress?.(progress)
        }
      })
      if (signal?.aborted) return fail('invalid', '已取消克隆', { code: 'cancelled' })
      return done(result)
    }
  }
}
