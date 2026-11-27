import { describe, expect, it } from 'vitest'
import type { ProjectPackView, WorldInfoView } from '../../../../../../../shared/dto/projects'
import type { PythonEnvStatus, PythonModule } from '../../../../../../../shared/dto/python-env'
import { packageSummary, pythonReadiness, reviewBlocker } from './review-run'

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

const module = (id: 'pylint' | 'sdk', state: PythonModule['state']): PythonModule => ({
  id,
  name: id === 'sdk' ? 'mc-netease-sdk' : 'pylint',
  version: state === 'missing' ? null : '1.0',
  state,
  error: null,
  target: null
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
  it('没有 2.7 时跳过全部脚本检查，缺模块时列出模块，齐全时列出版本', () => {
    expect(pythonReadiness(status('missing'))).toEqual({ kind: 'noPython' })
    expect(pythonReadiness(status('invalid'))).toEqual({ kind: 'noPython' })
    expect(
      pythonReadiness(
        status('incomplete', [module('pylint', 'outdated'), module('sdk', 'unknown')])
      )
    ).toEqual({ kind: 'noModules', names: ['mc-netease-sdk'] })
    expect(pythonReadiness(status('ready'))).toEqual({
      kind: 'ready',
      versions: 'Python 2.7.18 · pylint 1.0 · mc-netease-sdk 1.0'
    })
  })
})
