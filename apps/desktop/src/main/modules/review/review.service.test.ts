import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isOk, type Result } from '@workbench/shared'
import type { ReviewProgress } from '../../../shared/dto/review'
import { reviewDeps } from './__fixtures__/review-deps'
import { createReviewService, insideProject } from './review.service'

let root: string

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nw-review-test-'))
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

/** 项目 ID 为 26 位 Crockford Base32。 */
const P1 = `${'0'.repeat(25)}1`
const P2 = `${'0'.repeat(25)}2`

const codeOf = (result: Result<unknown>) => (isOk(result) ? null : result.code)

function deferred() {
  let resolve: () => void = () => undefined
  const promise = new Promise<void>((r) => (resolve = r))
  return { promise, resolve }
}

describe('模拟审查的运行', () => {
  it('没有 Python 时跳过脚本检查；结果映射回项目路径、保存为上次结果，临时目录删除', async () => {
    const deps = reviewDeps(root, {
      files: {
        'behavior_pack/manifest.json': '{"header":{"min_engine_version":[1,16,0]},"modules":[]}',
        'behavior_pack/entities/': '',
        'behavior_pack/scripts/a.py': '',
        'README.md': ''
      }
    })
    const service = createReviewService(deps)
    const result = await service.start(P1)
    if (!isOk(result)) throw new Error(result.message)
    expect(result.value.python).toMatchObject({ state: 'skipped', reason: 'no_python', files: 1 })
    expect(result.value.recognized).toEqual({ behavior: 1, resource: 0, world: false })
    expect(result.value.findings.map((f) => [f.rule, f.projectFile])).toEqual([
      ['root-extra-files', null]
    ])
    expect(result.value.firstFailing).toBeNull()
    const stages = vi.mocked(deps.publish).mock.calls.map(([p]) => p.stage)
    expect(stages[0]).toBe('package')
    expect(stages).toContain('python')
    expect(await readdir(join(root, 'library', 'tmp'))).toEqual([])
    expect(existsSync(join(root, 'storage', 'review', P1, 'last.json'))).toBe(true)
    const state = await service.state(P1)
    expect(state).toEqual({ running: null, last: result.value })
    expect((await service.state(P2)).last).toBeNull()
  })

  it('同项目同时只运行一个，不同项目可并行运行；取消仅影响目标项目', async () => {
    const gate = deferred()
    const deps = reviewDeps(root, { packageGate: gate.promise })
    const service = createReviewService(deps)
    const first = service.start(P1)
    expect(codeOf(await service.start(P1))).toBe('review_busy')
    const second = service.start(P2)
    const runningP1 = (await service.state(P1)).running
    const runningP2 = (await service.state(P2)).running
    expect(runningP1).toMatchObject<Partial<ReviewProgress>>({ projectId: P1, stage: 'package' })
    expect(runningP2).toMatchObject<Partial<ReviewProgress>>({ projectId: P2, stage: 'package' })
    service.cancel(P1)
    gate.resolve()
    expect(codeOf(await first)).toBe('review_cancelled')
    expect(isOk(await second)).toBe(true)
    expect(await readdir(join(root, 'library', 'tmp'))).toEqual([])
    expect((await service.state(P1)).last).toBeNull()
    expect((await service.state(P2)).last).not.toBeNull()
  })
})

describe('打开结果所在的文件', () => {
  it('只接受项目里的相对路径', () => {
    const dir = join(root, 'project')
    expect(insideProject(dir, 'a/b.py')).toBe(join(dir, 'a', 'b.py'))
    expect(insideProject(dir, '../x.py')).toBeNull()
    expect(insideProject(dir, 'C:/x.py')).toBeNull()
    expect(insideProject(dir, '.')).toBeNull()
  })

  it('文件用编辑器打开到行，目录用文件管理器打开，找不到时为 review_file_missing', async () => {
    const dir = join(root, 'project')
    await mkdir(join(dir, 'bp', 'scripts'), { recursive: true })
    await writeFile(join(dir, 'bp', 'scripts', 'a.py'), '')
    const deps = reviewDeps(root)
    const service = createReviewService(deps)
    const open = (projectFile: string, line: number | null = null) =>
      service.openFile({ projectId: P1, projectFile, line })
    expect(isOk(await open('bp/scripts/a.py', 12))).toBe(true)
    expect(deps.openInEditor).toHaveBeenCalledWith(dir, join(dir, 'bp', 'scripts', 'a.py'), 12)
    expect(isOk(await open('bp'))).toBe(true)
    expect(deps.openPath).toHaveBeenCalledWith(join(dir, 'bp'))
    expect(codeOf(await open('bp/missing.py'))).toBe('review_file_missing')
    expect(codeOf(await open('../outside.py'))).toBe('review_file_missing')
  })
})
