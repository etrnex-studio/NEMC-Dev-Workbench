import { describe, expect, it } from 'vitest'
import type { ProjectPackView, WorldInfoView } from '../../../../../../../shared/dto/projects'
import type { PythonEnvStatus, PythonModule } from '../../../../../../../shared/dto/python-env'
import type { ReviewPythonInfo } from '../../../../../../../shared/dto/review'
import { formatPythonMismatch, packageSummary, pythonReadiness, reviewBlocker } from './review-run'

const pack = (kind: 'behavior' | 'resource'): ProjectPackView => ({
  path: kind,
  kind,
  name: kind,
  description: '',
  uuid: `${kind}-uuid`,
  version: '1.0.0',
  minEngine: '',
  dependencies: []
})

const world = (path: string | null, levelName: string | null = '世界'): WorldInfoView => ({
  path,
  levelName,
  level: null,
  neverEntered: true,
  hasIcon: false,
  packs: []
})

const module = (
  id: 'pylint' | 'sdk',
  state: PythonModule['state'],
  extra: Partial<PythonModule> = {}
): PythonModule => ({
  id,
  name: id === 'sdk' ? 'mc-netease-sdk' : 'pylint',
  version: state === 'missing' ? null : id === 'pylint' ? '1.9.3' : '3.10',
  state,
  error: null,
  target: id === 'pylint' ? '1.9.3' : null,
  ...(id === 'pylint' ? { astroidVersion: '1.6.5', targetAstroid: '1.6.5' } : {}),
  ...extra
})

const status = (
  state: PythonEnvStatus['state'],
  modules: PythonModule[] = [module('pylint', 'installed'), module('sdk', 'installed')]
): PythonEnvStatus => ({
  state,
  path: 'python.exe',
  source: 'auto',
  pythonVersion: '2.7.18',
  pip: true,
  modules,
  customPath: null
})

describe('reviewBlocker', () => {
  it('包类项目要有包，世界类项目要有世界', () => {
    const base = { health: 'ok' as const, world: null }
    expect(reviewBlocker({ ...base, type: 'addon', packs: [pack('behavior')] })).toBeNull()
    expect(reviewBlocker({ ...base, type: 'texture', packs: [] })).toBe('noPacks')
    expect(reviewBlocker({ ...base, type: 'map', packs: [] })).toBe('noWorld')
    expect(reviewBlocker({ ...base, type: 'map', packs: [], world: world('.') })).toBeNull()
    expect(reviewBlocker({ ...base, type: null, packs: [pack('behavior')] })).toBe('noType')
    expect(reviewBlocker({ ...base, health: 'missing_dir', type: 'addon', packs: [] })).toBe(
      'broken'
    )
  })
})

describe('packageSummary', () => {
  it('包类项目只计包，世界类项目带世界名称', () => {
    const packs = [pack('behavior'), pack('resource'), pack('resource')]
    expect(packageSummary({ health: 'ok', type: 'addon', packs, world: null })).toEqual({
      world: null,
      behavior: 1,
      resource: 2
    })
    expect(
      packageSummary({ health: 'ok', type: 'lobby', packs, world: world('.', null) })
    ).toMatchObject({ world: '' })
  })
})

describe('pythonReadiness', () => {
  it('没有 2.7 时跳过全部脚本检查，缺模块时列出模块，齐全且对齐时列出版本', () => {
    expect(pythonReadiness(status('missing'))).toEqual({ kind: 'noPython' })
    expect(pythonReadiness(status('invalid'))).toEqual({ kind: 'noPython' })
    expect(
      pythonReadiness(
        status('incomplete', [
          module('pylint', 'outdated', { version: '1.9.5', astroidVersion: '1.6.6' }),
          module('sdk', 'unknown')
        ])
      )
    ).toEqual({ kind: 'noModules', names: ['mc-netease-sdk'] })
    expect(pythonReadiness(status('ready'))).toEqual({
      kind: 'ready',
      versions: 'Python 2.7.18 · pylint 1.9.3 / astroid 1.6.5 · mc-netease-sdk 3.10'
    })
  })

  it('pylint 或 astroid 未对齐时返回 outdated（非阻塞）并给出简洁目标版本', () => {
    const mismatched = status('ready', [
      module('pylint', 'outdated', { version: '1.9.5', astroidVersion: '1.6.6' }),
      module('sdk', 'installed')
    ])
    expect(pythonReadiness(mismatched)).toEqual({
      kind: 'outdated',
      versions: 'Python 2.7.18 · pylint 1.9.5 / astroid 1.6.6 · mc-netease-sdk 3.10',
      target: '1.9.3 / 1.6.5'
    })

    const astroidOnly = status('ready', [
      module('pylint', 'outdated', { version: '1.9.3', astroidVersion: '1.6.6' }),
      module('sdk', 'installed')
    ])
    expect(pythonReadiness(astroidOnly)).toEqual({
      kind: 'outdated',
      versions: 'Python 2.7.18 · pylint 1.9.3 / astroid 1.6.6 · mc-netease-sdk 3.10',
      target: '1.9.3 / 1.6.5'
    })
  })
})

describe('formatPythonMismatch', () => {
  const basePython: ReviewPythonInfo = {
    state: 'ran',
    reason: null,
    pythonVersion: '2.7.18',
    pylintVersion: '1.9.3',
    astroidVersion: '1.6.5',
    expectedPylintVersion: '1.9.3',
    expectedAstroidVersion: '1.6.5',
    versionMismatch: false,
    sdkVersion: '3.10',
    files: 5
  }

  it('未标记 versionMismatch 或历史结果不含该字段时返回 null', () => {
    expect(formatPythonMismatch(basePython)).toBeNull()
    expect(
      formatPythonMismatch({
        state: 'ran',
        reason: null,
        pythonVersion: '2.7.18',
        pylintVersion: '1.9.5',
        sdkVersion: '3.10',
        files: 5
      })
    ).toBeNull()
  })

  it('标记 versionMismatch 时返回目标 pylint / astroid 版本文本', () => {
    expect(
      formatPythonMismatch({
        ...basePython,
        pylintVersion: '1.9.5',
        astroidVersion: '1.6.6',
        versionMismatch: true
      })
    ).toBe('pylint 1.9.3 / astroid 1.6.5')

    expect(
      formatPythonMismatch({
        ...basePython,
        pylintVersion: '1.8.2',
        astroidVersion: null,
        expectedPylintVersion: null,
        expectedAstroidVersion: null,
        versionMismatch: true
      })
    ).toBe('pylint 1.9.3 / astroid 1.6.5')
  })
})
