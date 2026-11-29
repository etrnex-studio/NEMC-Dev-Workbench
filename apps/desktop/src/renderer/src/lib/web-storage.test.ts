import { describe, expect, it } from 'vitest'
import { readStorageJson, readStorageText, writeStorageJson, writeStorageText } from './web-storage'

function fakeStorage(broken = false): Storage {
  const map = new Map<string, string>()
  const fail = () => {
    throw new Error('denied')
  }
  return {
    get length() {
      return map.size
    },
    clear: () => (broken ? fail() : map.clear()),
    getItem: (k) => (broken ? fail() : (map.get(k) ?? null)),
    key: (i) => (broken ? fail() : ([...map.keys()][i] ?? null)),
    removeItem: (k) => (broken ? fail() : void map.delete(k)),
    setItem: (k, v) => (broken ? fail() : void map.set(k, v))
  }
}

describe('web-storage', () => {
  it('正常读写文本与 JSON，写入 null 时移除键', () => {
    const storage = fakeStorage()
    writeStorageText('a', '1', { storage })
    expect(readStorageText('a', { storage })).toBe('1')
    writeStorageText('a', null, { storage })
    expect(readStorageText('a', { storage })).toBeNull()

    writeStorageJson('b', { page: 2 }, { area: 'session', storage })
    expect(readStorageJson<{ page: number }>('b', { area: 'session', storage })).toEqual({
      page: 2
    })
  })

  it('存储抛错或 JSON 损坏时安全返回 null 且不抛异常', () => {
    const broken = fakeStorage(true)
    expect(() => writeStorageJson('k', { x: 1 }, { storage: broken })).not.toThrow()
    expect(readStorageJson('k', { storage: broken })).toBeNull()

    const storage = fakeStorage()
    storage.setItem('bad', '{not-json')
    expect(readStorageJson('bad', { area: 'session', storage })).toBeNull()
  })
})
