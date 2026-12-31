import { describe, expect, it } from 'vitest'
import { parseLauncherList } from './python-env.locate'
import {
  isPython27,
  parsePipShow,
  parsePylintVersion,
  parsePylintVersions,
  parsePythonVersion
} from './python-env.probe'
import { pylintModule } from './python-env.modules'

describe('python environment parsing', () => {
  it('reads the interpreter version printed by the probe code', () => {
    expect(parsePythonVersion('2.7.18\r\n')).toBe('2.7.18')
    expect(parsePythonVersion('3.12.1\n')).toBe('3.12.1')
    expect(parsePythonVersion('Python 2.7.18')).toBeNull()
    expect(parsePythonVersion('')).toBeNull()
    expect(isPython27('2.7.0')).toBe(true)
    expect(isPython27('2.7.18')).toBe(true)
    expect(isPython27('2.6.9')).toBe(false)
    expect(isPython27('3.12.1')).toBe(false)
  })

  it('reads both pylint and astroid versions from --version, with or without -m', () => {
    const python = 'Python 2.7.18 (v2.7.18:8d21aa21f2, Apr 20 2020) [MSC v.1500 64 bit (AMD64)]'
    expect(parsePylintVersions(`pylint 1.9.3, \nastroid 1.6.5\n${python}\n`)).toEqual({
      pylint: '1.9.3',
      astroid: '1.6.5'
    })
    expect(parsePylintVersions(`__main__.py 1.9.5, \r\nastroid 1.6.6\r\n${python}\r\n`)).toEqual({
      pylint: '1.9.5',
      astroid: '1.6.6'
    })
    expect(parsePylintVersions('pylint 1.8.2\nastroid 1.6.5\n')).toEqual({
      pylint: '1.8.2',
      astroid: '1.6.5'
    })
    expect(parsePylintVersions('pylint 1.9.3, \nastroid 1\n')).toEqual({
      pylint: '1.9.3',
      astroid: null
    })
    expect(parsePylintVersion(`pylint 1.9.3, \nastroid 1.6.5\n${python}\n`)).toBe('1.9.3')
    expect(parsePylintVersions('astroid 1.6.5\n')).toBeNull()
    expect(parsePylintVersions('No module named pylint')).toBeNull()
  })

  it('reads the version line of pip show', () => {
    const show = [
      'Name: mc-netease-sdk',
      'Version: 3.10.0.81573',
      'Summary: Netease ModSDK stubs',
      'Location: c:\\python27\\lib\\site-packages',
      ''
    ]
    expect(parsePipShow(show.join('\r\n'))).toBe('3.10.0.81573')
    expect(parsePipShow(show.join('\n'))).toBe('3.10.0.81573')
    expect(parsePipShow('WARNING: Package(s) not found: mc-netease-sdk\n')).toBeNull()
    expect(parsePipShow('Name: x\nVersion:\n')).toBeNull()
    expect(parsePipShow('')).toBeNull()
  })

  it('requires exact pylint 1.9.3 and astroid 1.6.5 calibration match', () => {
    expect(
      pylintModule({ kind: 'found', version: '1.9.3', astroidVersion: '1.6.5' })
    ).toMatchObject({
      state: 'installed',
      version: '1.9.3',
      astroidVersion: '1.6.5',
      target: '1.9.3',
      targetAstroid: '1.6.5'
    })
    expect(pylintModule({ kind: 'found', version: '1.9.3', astroidVersion: null })).toMatchObject({
      state: 'installed',
      version: '1.9.3',
      astroidVersion: null
    })
    expect(
      pylintModule({ kind: 'found', version: '1.9.5', astroidVersion: '1.6.6' })
    ).toMatchObject({
      state: 'outdated',
      version: '1.9.5',
      astroidVersion: '1.6.6'
    })
    expect(
      pylintModule({ kind: 'found', version: '1.8.2', astroidVersion: '1.6.5' })
    ).toMatchObject({
      state: 'outdated',
      version: '1.8.2',
      astroidVersion: '1.6.5'
    })
    expect(
      pylintModule({ kind: 'found', version: '1.9.3', astroidVersion: '1.6.6' })
    ).toMatchObject({
      state: 'outdated',
      version: '1.9.3',
      astroidVersion: '1.6.6'
    })
  })

  it('lists interpreters from both py launcher formats', () => {
    const legacy = [
      'Installed Pythons found by py Launcher for Windows',
      ' -3.12-64       C:\\Program Files\\Python312\\python.exe *',
      ' -2.7-64        C:\\Python27\\python.exe',
      ''
    ].join('\r\n')
    expect(parseLauncherList(legacy)).toEqual([
      'C:\\Program Files\\Python312\\python.exe',
      'C:\\Python27\\python.exe'
    ])
    const current =
      ' -V:3.12 *        D:\\py\\python.exe\r\n -V:2.7           E:\\Python27\\python.exe\r\n'
    expect(parseLauncherList(current)).toEqual(['D:\\py\\python.exe', 'E:\\Python27\\python.exe'])
    expect(parseLauncherList('No installed Pythons found!')).toEqual([])
  })
})
