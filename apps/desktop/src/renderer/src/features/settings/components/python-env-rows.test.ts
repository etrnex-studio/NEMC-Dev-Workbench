import { describe, expect, it } from 'vitest'
import type { PythonEnvStatus, PythonModule } from '../../../../../shared/dto/python-env'
import {
  formatModuleSpec,
  formatModuleVersion,
  moduleRows,
  outdatedCalibrationTarget
} from './python-env-rows'

const SDK = 'mc-netease-sdk'
const IDLE = { installing: null, busy: false } as const

function env(o: {
  state: PythonEnvStatus['state']
  pip?: boolean | null
  pylint?: [PythonModule['state'], string | null, (string | null)?]
  sdk?: [PythonModule['state'], string | null]
}): PythonEnvStatus {
  const [pylintState, pylintVersion, astroidVersion = null] = o.pylint ?? ['unknown', null, null]
  const [sdkState, sdkVersion] = o.sdk ?? ['unknown', null]
  return {
    state: o.state,
    path: o.state === 'missing' ? null : 'C:\\Python27\\python.exe',
    source: 'auto',
    pythonVersion: '2.7.18',
    pip: o.pip ?? null,
    customPath: null,
    modules: [
      {
        id: 'pylint',
        name: 'pylint',
        version: pylintVersion,
        astroidVersion,
        state: pylintState,
        error: null,
        target: '1.9.3',
        targetAstroid: '1.6.5'
      },
      { id: 'sdk', name: SDK, version: sdkVersion, state: sdkState, error: null, target: null }
    ]
  }
}

/** [行, 状态, 动作, 是否锁定]。 */
const summary = (rows: ReturnType<typeof moduleRows>) =>
  rows.map((r) => [r.task, r.state, r.action, r.locked])

describe('python module rows', () => {
  it('locks the install actions while no Python 2.7 is confirmed', () => {
    for (const state of ['missing', 'invalid'] as const) {
      expect(summary(moduleRows(env({ state }), IDLE))).toEqual([
        ['pylint', 'unknown', 'install', true],
        ['sdk', 'unknown', 'install', true]
      ])
    }
  })

  it('offers install for missing modules and update for the latest-only stub', () => {
    const missing = env({
      state: 'incomplete',
      pip: true,
      pylint: ['missing', null],
      sdk: ['missing', null]
    })
    expect(summary(moduleRows(missing, IDLE))).toEqual([
      ['pylint', 'missing', 'install', false],
      ['sdk', 'missing', 'install', false]
    ])
    const ready = env({
      state: 'ready',
      pip: true,
      pylint: ['installed', '1.9.3', '1.6.5'],
      sdk: ['installed', '3.10']
    })
    expect(summary(moduleRows(ready, IDLE))).toEqual([
      ['pylint', 'installed', null, false],
      ['sdk', 'installed', 'update', false]
    ])
    expect(outdatedCalibrationTarget(ready)).toBeNull()
  })

  it('offers align action for misaligned pylint versions (downgrade, upgrade, or astroid drift)', () => {
    for (const [ver, astroid] of [
      ['1.9.5', '1.6.6'],
      ['1.8.2', '1.6.0'],
      ['1.9.3', '1.6.6'],
      ['1.9.5', null]
    ] as const) {
      const outdated = env({
        state: 'ready',
        pip: true,
        pylint: ['outdated', ver, astroid],
        sdk: ['installed', '3.10']
      })
      const row = moduleRows(outdated, IDLE)[0]!
      expect(row).toMatchObject({
        state: 'outdated',
        version: ver,
        astroidVersion: astroid,
        target: '1.9.3',
        targetAstroid: '1.6.5',
        action: 'align',
        locked: false
      })
      expect(outdatedCalibrationTarget(outdated)).toBe('pylint 1.9.3 / astroid 1.6.5')
    }
  })

  it('formats module version display and spec with or without astroid', () => {
    expect(formatModuleVersion({ version: '1.9.5', astroidVersion: '1.6.6' })).toBe(
      '1.9.5 · astroid 1.6.6'
    )
    expect(formatModuleVersion({ version: '1.9.5', astroidVersion: null })).toBe('1.9.5')
    expect(formatModuleVersion({ version: null, astroidVersion: null })).toBeNull()
    expect(formatModuleSpec('1.9.3', '1.6.5')).toBe('1.9.3 / astroid 1.6.5')
    expect(formatModuleSpec('1.9.3', null)).toBe('1.9.3')
  })

  it('puts a pip row first when pip is missing and locks the module actions', () => {
    const noPip = env({
      state: 'incomplete',
      pip: false,
      pylint: ['missing', null],
      sdk: ['unknown', null]
    })
    expect(summary(moduleRows(noPip, IDLE))).toEqual([
      ['pip', 'missing', 'install', false],
      ['pylint', 'missing', 'install', true],
      ['sdk', 'unknown', 'install', true]
    ])
  })

  it('marks the running row and locks every action while detecting or installing', () => {
    const missing = env({
      state: 'incomplete',
      pip: true,
      pylint: ['missing', null],
      sdk: ['missing', null]
    })
    expect(summary(moduleRows(missing, { installing: 'sdk', busy: false }))).toEqual([
      ['pylint', 'missing', 'install', true],
      ['sdk', 'running', 'install', true]
    ])
    expect(moduleRows(missing, { installing: null, busy: true }).every((r) => r.locked)).toBe(true)
  })
})
