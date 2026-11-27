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
})
