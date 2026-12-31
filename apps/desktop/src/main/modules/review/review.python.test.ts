import { readdirSync, existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isOk, type Result } from '@workbench/shared'
import type { LauncherConfig } from '@workbench/workspace-core'
import {
  processResult,
  pythonStatus,
  reviewDeps,
  type RunIsolated
} from './__fixtures__/review-deps'
import { lintReason, planOf } from './review.python'
import { createReviewService } from './review.service'

let root: string

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nw-review-py-test-'))
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

/** 项目 ID 为 26 位 Crockford Base32。 */
const P1 = `${'0'.repeat(25)}1`

const codeOf = (result: Result<unknown>) => (isOk(result) ? null : result.code)

describe('planOf', () => {
  it('没有脚本、没有 2.7 时跳过；缺少 pylint 或存根时只做不需要它们的检查', () => {
    expect(planOf(pythonStatus(), 0).info).toMatchObject({ state: 'skipped', reason: 'no_scripts' })
    const missing = pythonStatus({ state: 'missing', path: null, pythonVersion: null })
    expect(planOf(missing, 2).info).toMatchObject({ state: 'skipped', reason: 'no_python' })
    const py3 = pythonStatus({ state: 'invalid', pythonVersion: '3.12.0' })
    expect(planOf(py3, 2).run).toBe(false)
    const noPylint = planOf(pythonStatus({ state: 'incomplete' }, { pylint: 'missing' }), 2)
    expect(noPylint).toMatchObject({ run: true, lint: false, info: { reason: 'no_pylint' } })
    const noSdk = planOf(pythonStatus({ state: 'incomplete' }, { sdk: 'missing' }), 2)
    expect(noSdk).toMatchObject({
      run: true,
      lint: false,
      info: { state: 'partial', reason: 'no_sdk' }
    })
    const ready = planOf(
      pythonStatus({}, { pylint: 'outdated', pylintVersion: '1.9.5', astroidVersion: '1.6.6' }),
      2
    )
    expect(ready).toMatchObject({
      run: true,
      lint: true,
      info: {
        state: 'ran',
        reason: null,
        pylintVersion: '1.9.5',
        astroidVersion: '1.6.6',
        expectedPylintVersion: '1.9.3',
        expectedAstroidVersion: '1.6.5',
        versionMismatch: true
      }
    })
  })

  it('按精确校准规则标记 pylint 与 astroid 的版本对齐状态', () => {
    expect(planOf(pythonStatus(), 2).info).toMatchObject({
      pylintVersion: '1.9.3',
      astroidVersion: '1.6.5',
      expectedPylintVersion: '1.9.3',
      expectedAstroidVersion: '1.6.5',
      versionMismatch: false
    })
    for (const [pylintVersion, astroidVersion] of [
      ['1.9.5', '1.6.6'],
      ['1.8.2', '1.6.5'],
      ['1.9.3', '1.6.6']
    ] as const) {
      expect(
        planOf(pythonStatus({}, { pylint: 'outdated', pylintVersion, astroidVersion }), 2).info
      ).toMatchObject({
        state: 'ran',
        pylintVersion,
        astroidVersion,
        expectedPylintVersion: '1.9.3',
        expectedAstroidVersion: '1.6.5',
        versionMismatch: true
      })
    }
    expect(
      planOf(
        pythonStatus(
          { state: 'incomplete' },
          { pylint: 'outdated', pylintVersion: '1.9.5', astroidVersion: '1.6.6', sdk: 'missing' }
        ),
        2
      ).info
    ).toMatchObject({
      state: 'partial',
      reason: 'no_sdk',
      versionMismatch: true
    })
  })
})

/** 假的启动脚本：读配置，按 respond 写出结果，再从 stderr 报两行进度。 */
function fakeLauncher(respond: (config: LauncherConfig) => unknown, code = 0) {
  return vi.fn<RunIsolated>(async (args, options) => {
    const config = JSON.parse(await readFile(args[2] ?? '', 'utf8')) as LauncherConfig
    await writeFile(config.output, JSON.stringify(respond(config)))
    options?.onOutput?.('@@progress 0 1 0')
    options?.onOutput?.('@@progress 1 1 -1')
    return processResult(code)
  })
}

const scanned = (config: LauncherConfig, extra: object = {}) => ({
  python: '2.7.18',
  pylint: '1.9.3',
  astroid: '1.6.5',
  files: config.files.map(() => ({ error: null, syntax: null, names: [], imports: [] })),
  ...extra
})

describe('运行启动脚本', () => {
  it('隔离运行；pylint 消息按机审实测分级并映射回项目路径；进度带当前文件', async () => {
    const message = {
      file: 0,
      line: 1,
      column: 0,
      messageId: 'E0401',
      symbol: 'import-error',
      message: "Unable to import 'mod.client.ui.viewBinder'"
    }
    const launcher = fakeLauncher((config) => {
      expect(config.pylint?.fixes.hide).toHaveLength(13)
      expect(readdirSync(config.stubs)).toEqual([])
      return scanned(config, { lint: { state: 'ran', messages: [message] } })
    })
    let work = ''
    const run = vi.fn<RunIsolated>(async (args, options) => {
      // 解释器与隔离（-E、工作目录、PYLINTRC）由 Python 环境负责，这里只给启动脚本与配置
      expect(args.slice(0, 2)).toEqual(['-B', 'review_launcher.py'])
      expect(options.timeoutMs).toBe(10 * 60_000)
      work = join(args[2] ?? '', '..')
      return launcher(args, options)
    })
    const deps = reviewDeps(root, { status: pythonStatus(), run })
    const result = await createReviewService(deps).start(P1)
    if (!isOk(result)) throw new Error(result.message)
    expect(result.value.python).toMatchObject({
      state: 'ran',
      pylintVersion: '1.9.3',
      astroidVersion: '1.6.5',
      expectedPylintVersion: '1.9.3',
      expectedAstroidVersion: '1.6.5',
      versionMismatch: false,
      files: 1
    })
    const pylint = result.value.findings.find((f) => f.rule === 'pylint')
    expect(pylint).toMatchObject({
      severity: 'error',
      gap: 'view-binder',
      file: 'behavior_pack/scripts/modMain.py',
      projectFile: 'behavior_pack/scripts/modMain.py'
    })
    expect(result.value.firstFailing).toBe('python')
    const python = vi
      .mocked(deps.publish)
      .mock.calls.map(([p]) => p)
      .filter((p) => p.stage === 'python')
    expect(python.map((p) => [p.ratio, p.detail])).toContainEqual([
      0,
      'behavior_pack/scripts/modMain.py'
    ])
    expect(existsSync(work)).toBe(false)
  })

  it('启动脚本回报非校准版本时记录 astroidVersion 与 versionMismatch 为 true', async () => {
    const cases: readonly [string, string][] = [
      ['1.9.5', '1.6.6'],
      ['1.8.2', '1.6.5'],
      ['1.9.3', '1.6.6']
    ]
    for (const [pylint, astroid] of cases) {
      const run = fakeLauncher((config) =>
        scanned(config, { pylint, astroid, lint: { state: 'ran', messages: [] } })
      )
      const result = await createReviewService(
        reviewDeps(root, {
          status: pythonStatus(
            {},
            { pylint: 'outdated', pylintVersion: pylint, astroidVersion: astroid }
          ),
          run
        })
      ).start(P1)
      if (!isOk(result)) throw new Error(result.message)
      expect(result.value.python).toMatchObject({
        state: 'ran',
        pylintVersion: pylint,
        astroidVersion: astroid,
        expectedPylintVersion: '1.9.3',
        expectedAstroidVersion: '1.6.5',
        versionMismatch: true
      })
    }
  })

  it('pylint 没能运行（找不到存根）时为 partial / no_sdk，其余结果保留', async () => {
    const run = fakeLauncher((config) =>
      scanned(config, {
        lint: { state: 'failed', error: 'LauncherError: stub mod', messages: [] }
      })
    )
    const result = await createReviewService(
      reviewDeps(root, { status: pythonStatus(), run })
    ).start(P1)
    expect(isOk(result) && result.value.python).toMatchObject({
      state: 'partial',
      reason: 'no_sdk'
    })
  })

  it('启动脚本没能完成（退出码不为 0、输出无效、超时、解释器不见了）时只跳过脚本检查，其他结果照常保存', async () => {
    const review = async (run: RunIsolated) => {
      const result = await createReviewService(
        reviewDeps(root, { status: pythonStatus(), run })
      ).start(P1)
      if (!isOk(result)) throw new Error(result.message)
      expect(result.value.recognized).toMatchObject({ behavior: 1, resource: 1 })
      return result.value.python
    }
    expect(await review(fakeLauncher(scanned, 3))).toMatchObject({
      state: 'skipped',
      reason: 'failed'
    })
    expect(await review(fakeLauncher(() => ({ files: [] })))).toMatchObject({ reason: 'failed' })
    const timeout = vi.fn<RunIsolated>(async () => processResult(null, { error: 'timeout' }))
    expect(await review(timeout)).toMatchObject({ state: 'skipped', reason: 'timeout' })
    const gone = vi.fn<RunIsolated>(async () => processResult(null, { error: 'not_found' }))
    expect(await review(gone)).toMatchObject({ reason: 'no_python' })
  })

  it('取消时整次审查以 review_cancelled 结束', async () => {
    // 运行中取消：结束进程后结果为 failed，审查不保存
    const run = vi.fn<RunIsolated>(async () => {
      service.cancel(P1)
      return processResult(null, { error: 'failed' })
    })
    const service = createReviewService(reviewDeps(root, { status: pythonStatus(), run }))
    expect(codeOf(await service.start(P1))).toBe('review_cancelled')
  })
})

describe('lintReason', () => {
  it('缺少 pylint、缺少存根与其他运行错误分开', () => {
    expect(lintReason('ImportError: No module named pylint')).toBe('no_pylint')
    expect(lintReason('LauncherError: stub mod_log')).toBe('no_sdk')
    expect(lintReason('UnicodeError: path')).toBe('lint_failed')
    expect(lintReason(null)).toBe('lint_failed')
  })
})
