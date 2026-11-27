import { describe, expect, it } from 'vitest'
import type { ProcessResult } from '../../infra/process-runner'
import {
  createRepoOps,
  gitFailure,
  parseCloneProgress,
  parseLastCommit,
  parseStatus,
  tokenEnv
} from './git.repo'

const result = (code: number, stdout = '', stderr = ''): ProcessResult => ({
  code,
  stdout,
  stderr,
  error: null
})

describe('git 仓库操作', () => {
  it('解析 porcelain v2 状态', () => {
    const out = [
      '# branch.oid (initial)',
      '# branch.head main',
      '1 .M N... 100644 100644 100644 a b x.json',
      '2 R. N... 100644 100644 100644 a b R100 new name.json\told.json',
      '? 新 文件.txt',
      '! ignored.log'
    ].join('\n')
    expect(parseStatus(out)).toEqual({
      branch: 'main',
      ahead: 0,
      behind: 0,
      hasCommits: false,
      changes: 3,
      files: [
        { status: 'M', path: 'x.json' },
        { status: 'R', path: 'new name.json' },
        { status: '??', path: '新 文件.txt' }
      ]
    })
    expect(parseStatus('# branch.oid abc\n# branch.head dev\n# branch.ab +2 -1')).toMatchObject({
      ahead: 2,
      behind: 1,
      hasCommits: true
    })
  })

  it('解析最近一次提交', () => {
    expect(parseLastCommit('abc123\0' + '1700000000\0初始提交\n\n')).toEqual({
      hash: 'abc123',
      subject: '初始提交',
      at: 1_700_000_000_000
    })
    expect(parseLastCommit('')).toBeNull()
  })

  it('提交说明只取第一行，紧跟的第二行与正文都不算', () => {
    const body = '修复封面\n第二行紧跟标题\n\n正文段落\n'
    expect(parseLastCommit('abc123\0' + '1700000000\0' + body)?.subject).toBe('修复封面')
    expect(parseLastCommit('abc123\0' + '1700000000\0\n  前面有空行\r\n下一行')?.subject).toBe(
      '前面有空行'
    )
  })

  it('令牌只出现在环境变量里', () => {
    const env = tokenEnv('gho_x')
    expect(env['GIT_CONFIG_KEY_0']).toBe('http.https://github.com/.extraheader')
    expect(env['GIT_CONFIG_VALUE_0']).not.toContain('gho_x')
    expect(Buffer.from(env['GIT_CONFIG_VALUE_0']!.split(' ').pop()!, 'base64').toString()).toBe(
      'x-access-token:gho_x'
    )
    expect(tokenEnv(null)).toEqual({})
  })

  it('常见失败转成说明', () => {
    expect(
      gitFailure(result(128, '', 'Author identity unknown\n*** Please tell me who you are.'))
    ).toMatchObject({ code: 'git_identity' })
    expect(gitFailure(result(1, 'nothing to commit, working tree clean'))).toMatchObject({
      code: 'git_clean'
    })
    expect(gitFailure(result(128, '', 'fatal: Authentication failed for x'))).toMatchObject({
      code: 'git_auth'
    })
    expect(gitFailure(result(128, '', 'fatal: not a git repository'))).toMatchObject({
      code: 'git_failed',
      message: 'fatal: not a git repository'
    })
  })

  it('不是仓库时状态为空；推送带令牌环境变量，参数里没有令牌', async () => {
    const calls: { args: readonly string[]; env?: Record<string, string> }[] = []
    const ops = createRepoOps(
      async (_file, args, options) => {
        calls.push({ args, env: options?.env as Record<string, string> })
        return args.includes('rev-parse')
          ? result(128, '', 'fatal: not a git repository')
          : result(0)
      },
      'git',
      async () => result(0)
    )
    expect(await ops.status('/p')).toMatchObject({ kind: 'ok', value: { isRepo: false } })
    await ops.push('/p', 'gho_secret')
    const push = calls.at(-1)!
    expect(push.args.join(' ')).not.toContain('gho_secret')
    expect(push.env?.['GIT_TERMINAL_PROMPT']).toBe('0')
    expect(push.env?.['GIT_CONFIG_COUNT']).toBe('1')
  })
})

describe('克隆进度与取消', () => {
  it('解析 git clone --progress 的输出', () => {
    expect(parseCloneProgress('Receiving objects:  45% (12/27), 1.2 MiB | 2 MiB/s')).toEqual({
      phase: 'receiving',
      percent: 45
    })
    expect(parseCloneProgress('remote: Counting objects: 100% (8/8), done.')).toEqual({
      phase: 'counting',
      percent: 100
    })
    expect(parseCloneProgress("Cloning into 'dest'...")).toBeNull()
  })

  it('克隆带 --progress、不弹凭据窗口，回报进度；中止后返回已取消', async () => {
    const seen: { args: readonly string[]; env?: Record<string, string> }[] = []
    const ops = createRepoOps(
      async () => result(0),
      'git',
      async (_file, args, options) => {
        seen.push({ args, env: options?.env as Record<string, string> })
        options?.onOutput?.('Receiving objects:  50% (1/2)')
        return result(options?.signal?.aborted ? 1 : 0)
      }
    )
    const progress: unknown[] = []
    expect(
      await ops.clone({
        url: 'https://github.com/a/b.git',
        dest: '/d',
        token: null,
        onProgress: (p) => progress.push(p)
      })
    ).toEqual({ kind: 'ok', value: null })
    expect(seen[0]?.args).toEqual(['clone', '--progress', '--', 'https://github.com/a/b.git', '/d'])
    expect(seen[0]?.env?.['GCM_INTERACTIVE']).toBe('never')
    expect(progress).toEqual([{ phase: 'receiving', percent: 50 }])
    const controller = new AbortController()
    controller.abort()
    expect(
      await ops.clone({
        url: 'https://github.com/a/b.git',
        dest: '/d',
        token: null,
        signal: controller.signal
      })
    ).toMatchObject({ code: 'cancelled' })
  })
})
