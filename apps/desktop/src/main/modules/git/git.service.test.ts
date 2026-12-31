import { describe, expect, it, vi } from 'vitest'
import { fail, ok, compareVersions } from '@workbench/shared'
import type { ProcessResult } from '../../infra/process-runner'
import { commonDirs, createGitService, type GitDeps } from './git.service'
import { parseGitVersion } from './git.version'

const result = (code: number | null, stdout = ''): ProcessResult => ({
  code,
  stdout,
  stderr: '',
  error: code === null ? 'not_found' : null
})

/** 假的 git：versions 给出每个路径的 --version 输出，identity 给出全局身份。 */
function deps(options: {
  versions: Record<string, string>
  found?: string[]
  custom?: string | null
  identity?: { name?: string; email?: string }
}): GitDeps & { saved: (string | null)[] } {
  let custom = options.custom ?? null
  const saved: (string | null)[] = []
  return {
    saved,
    host: { platform: 'linux', env: {} },
    find: async () => options.found ?? [],
    stream: async () => result(0),
    run: async (file, args) => {
      if (args[0] === '--version') {
        const out = options.versions[file]
        return out ? result(0, `${out}\n`) : result(null)
      }
      const value = args[3] === 'user.name' ? options.identity?.name : options.identity?.email
      return value ? result(0, `${value}\n`) : result(1)
    },
    customPath: {
      get: async () => custom,
      set: async (path) => {
        custom = path
        saved.push(path)
      }
    },
    choose: vi.fn(async () => ok('/opt/git/bin/git'))
  }
}

describe('git 版本', () => {
  it('解析各平台的版本输出并比较', () => {
    expect(parseGitVersion('git version 2.47.1.windows.2')).toBe('2.47.1')
    expect(parseGitVersion('git version 2.39.5 (Apple Git-154)')).toBe('2.39.5')
    expect(parseGitVersion('git version 2.30')).toBe('2.30.0')
    expect(parseGitVersion('not git')).toBeNull()
    expect(compareVersions('2.27.9', '2.28.0')).toBeLessThan(0)
    expect(compareVersions('2.47.1', '2.28.0')).toBeGreaterThan(0)
  })
})

describe('git 检测', () => {
  it('自动查找：跳过不能运行的候选，读取全局身份', async () => {
    const git = createGitService(
      deps({
        found: ['/broken/git', '/usr/bin/git'],
        versions: { '/usr/bin/git': 'git version 2.43.0' },
        identity: { name: 'Steve', email: '' }
      })
    )
    expect(await git.detect()).toMatchObject({
      state: 'found',
      path: '/usr/bin/git',
      source: 'common',
      version: '2.43.0',
      identity: { name: 'Steve', email: '' }
    })
  })

  it('没有找到时为 missing；版本过低时为 outdated', async () => {
    expect((await createGitService(deps({ versions: {} })).detect()).state).toBe('missing')
    const old = deps({ found: ['/x/git'], versions: { '/x/git': 'git version 2.20.1' } })
    expect(await createGitService(old).detect()).toMatchObject({
      state: 'outdated',
      source: 'path'
    })
  })

  it('手动指定的路径不能运行时为 invalid，不回退到自动查找', async () => {
    const git = createGitService(
      deps({
        custom: '/bad/git',
        found: ['/usr/bin/git'],
        versions: { '/usr/bin/git': 'git version 2.43.0' }
      })
    )
    expect(await git.detect()).toMatchObject({
      state: 'invalid',
      path: '/bad/git',
      customPath: '/bad/git'
    })
  })

  it('经对话框选择：校验通过才保存；可以恢复自动查找', async () => {
    const d = deps({ versions: { '/opt/git/bin/git': 'git version 2.45.0' } })
    const git = createGitService(d)
    const chosen = await git.choosePath()
    expect(chosen).toMatchObject({ kind: 'ok', value: { state: 'found', source: 'custom' } })
    expect(d.saved).toEqual(['/opt/git/bin/git'])
    expect((await git.resetPath()).customPath).toBeNull()

    const bad = deps({ versions: {} })
    expect(await createGitService(bad).choosePath()).toMatchObject({ code: 'git_invalid' })
    expect(bad.saved).toEqual([])
    const cancelled = {
      ...bad,
      choose: async () => fail('invalid', '已取消', { code: 'cancelled' })
    }
    expect(await createGitService(cancelled).choosePath()).toMatchObject({ code: 'cancelled' })
  })

  it('Windows 的常见安装位置', () => {
    const dirs = commonDirs({
      platform: 'win32',
      env: { ProgramFiles: 'C:\\Program Files', LOCALAPPDATA: 'C:\\L' }
    })
    expect(dirs.some((d) => d.endsWith('Git\\cmd') || d.endsWith('Git/cmd'))).toBe(true)
    expect(commonDirs({ platform: 'darwin', env: {} })).not.toContain('/usr/bin')
  })

  it('detect() 缓存结果、合并并发调用，并在路径失效或 forceRefresh 时刷新', async () => {
    const existing = new Set(['/usr/bin/git'])
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const baseDeps = deps({
      found: ['/usr/bin/git'],
      versions: { '/usr/bin/git': 'git version 2.45.1' },
      identity: { name: 'Alex', email: 'alex@example.com' }
    })
    const run = vi.fn(async (file: string, args: readonly string[]) => {
      if (args[0] === '--version') await gate
      return baseDeps.run(file, args)
    })
    const git = createGitService({
      ...baseDeps,
      run,
      pathExists: async (p) => existing.has(p)
    })

    const p1 = git.detect()
    const p2 = git.detect()
    release()
    const [r1, r2] = await Promise.all([p1, p2])
    expect(r1).toEqual(r2)
    expect(r1.state).toBe('found')
    // 仅执行 1 次 --version + 2 次 config --global
    expect(run).toHaveBeenCalledTimes(3)

    // 命中缓存不再启动 git
    expect(await git.detect()).toEqual(r1)
    expect(run).toHaveBeenCalledTimes(3)

    // forceRefresh 强制重新探测
    await git.detect({ forceRefresh: true })
    expect(run).toHaveBeenCalledTimes(6)

    // 缓存路径被删除后自动失效并重新探测
    existing.delete('/usr/bin/git')
    await git.detect()
    expect(run).toHaveBeenCalledTimes(9)
  })

  it('repo() 走轻量路径不调用 git config --global，且与 detect() 共享可执行文件缓存', async () => {
    const existing = new Set(['/usr/bin/git'])
    const baseDeps = deps({
      found: ['/usr/bin/git'],
      versions: { '/usr/bin/git': 'git version 2.45.1' },
      identity: { name: 'Steve', email: 'steve@example.com' }
    })
    const run = vi.fn(baseDeps.run)
    const git = createGitService({
      ...baseDeps,
      run,
      pathExists: async (p) => existing.has(p)
    })

    const [repoA, repoB] = await Promise.all([git.repo(), git.repo()])
    expect(repoA).not.toBeNull()
    expect(repoB).not.toBeNull()
    expect(run).toHaveBeenCalledTimes(1)
    expect(run.mock.calls.every(([, args]) => args[0] === '--version')).toBe(true)

    // 后续 repo() 命中缓存，零进程调用
    expect(await git.repo()).not.toBeNull()
    expect(run).toHaveBeenCalledTimes(1)

    // detect() 复用已解析的可执行文件，仅补充读取 identity（2 次 config）
    const status = await git.detect()
    expect(status).toMatchObject({
      state: 'found',
      path: '/usr/bin/git',
      identity: { name: 'Steve', email: 'steve@example.com' }
    })
    expect(run).toHaveBeenCalledTimes(3)
  })
})
