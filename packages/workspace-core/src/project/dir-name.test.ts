import { describe, expect, it } from 'vitest'
import { safeDirName } from './dir-name'

const none = new Set<string>()

describe('safeDirName', () => {
  it('保留中文、字母与数字', () => {
    expect(safeDirName('星露农场扩展', none)).toBe('星露农场扩展')
    expect(safeDirName('Farm_2.0', none)).toBe('Farm_2.0')
  })

  it('非法字符与空白替换为 -，并合并、去掉首尾', () => {
    expect(safeDirName('  a<b>c:"d"/e\\f|g?h*  ', none)).toBe('a-b-c-d-e-f-g-h')
    expect(safeDirName('农场   扩展\t包', none)).toBe('农场-扩展-包')
    expect(safeDirName('a\u0000b\u001fc', none)).toBe('a-b-c')
  })

  it('去掉首尾的点与 -', () => {
    expect(safeDirName('...hidden...', none)).toBe('hidden')
    expect(safeDirName('-x-', none)).toBe('x')
  })

  it('避开 Windows 保留名，不区分大小写，含扩展名', () => {
    expect(safeDirName('CON', none)).toBe('CON_')
    expect(safeDirName('nul', none)).toBe('nul_')
    expect(safeDirName('com1', none)).toBe('com1_')
    expect(safeDirName('LPT9.txt', none)).toBe('LPT9_.txt')
    expect(safeDirName('console', none)).toBe('console')
  })

  it('空名或只有非法字符时回退为 project', () => {
    expect(safeDirName('', none)).toBe('project')
    expect(safeDirName('???', none)).toBe('project')
  })

  it('最长 48 个字符', () => {
    expect([...safeDirName('长'.repeat(100), none)]).toHaveLength(48)
  })

  it('重名时追加 -2、-3，不区分大小写', () => {
    expect(safeDirName('Farm', new Set(['farm']))).toBe('Farm-2')
    expect(safeDirName('Farm', new Set(['FARM', 'farm-2']))).toBe('Farm-3')
    expect(safeDirName('', new Set(['project']))).toBe('project-2')
  })

  it('加后缀后仍不超过 48 个字符', () => {
    const long = 'a'.repeat(60)
    const name = safeDirName(long, new Set(['a'.repeat(48)]))
    expect(name).toBe(`${'a'.repeat(46)}-2`)
  })
})
