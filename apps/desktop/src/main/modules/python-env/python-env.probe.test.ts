import { describe, expect, it } from 'vitest'
import { parseLauncherList } from './python-env.locate'
import {
  isPython27,
  parsePipShow,
  parsePylintVersion,
  parsePythonVersion,
  sameMinor
} from './python-env.probe'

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

  it('reads the pylint version from --version, with or without -m', () => {
    const python = 'Python 2.7.18 (v2.7.18:8d21aa21f2, Apr 20 2020) [MSC v.1500 64 bit (AMD64)]'
    expect(parsePylintVersion(`pylint 1.9.5, \nastroid 1.6.6\n${python}\n`)).toBe('1.9.5')
    expect(parsePylintVersion(`__main__.py 1.9.5, \r\nastroid 1.6.6\r\n${python}\r\n`)).toBe(
      '1.9.5'
    )
    expect(parsePylintVersion('pylint 1.7.6\nastroid 1.5.3\n')).toBe('1.7.6')
    expect(parsePylintVersion('astroid 1.6.6\n')).toBeNull()
    expect(parsePylintVersion('No module named pylint')).toBeNull()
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

  it('compares major and minor only', () => {
    expect(sameMinor('1.9.4', '1.9.5')).toBe(true)
    expect(sameMinor('1.8.4', '1.9.5')).toBe(false)
    expect(sameMinor('1.10.0', '1.1.0')).toBe(false)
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
