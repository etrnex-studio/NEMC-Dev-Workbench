import { describe, expect, it } from 'vitest'
import {
  isSiderToggleShortcut,
  readSiderCollapsed,
  writeSiderCollapsed
} from './use-sider-collapse'

function memoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => [...store.keys()][index] ?? null,
    removeItem: (key: string) => void store.delete(key),
    setItem: (key: string, value: string) => void store.set(key, value)
  }
}

describe('use-sider-collapse', () => {
  it('默认展开，写入后按存储状态恢复', () => {
    const storage = memoryStorage()
    expect(readSiderCollapsed(storage)).toBe(false)
    writeSiderCollapsed(true, storage)
    expect(readSiderCollapsed(storage)).toBe(true)
    writeSiderCollapsed(false, storage)
    expect(readSiderCollapsed(storage)).toBe(false)
  })

  it('响应 Ctrl+B 与 Cmd+B，但避开输入框与带 Shift/Alt 的组合键', () => {
    const base = { altKey: false, shiftKey: false, ctrlKey: false, metaKey: false, target: null }
    expect(isSiderToggleShortcut({ ...base, ctrlKey: true, key: 'b' })).toBe(true)
    expect(isSiderToggleShortcut({ ...base, metaKey: true, key: 'B' })).toBe(true)
    expect(isSiderToggleShortcut({ ...base, ctrlKey: true, shiftKey: true, key: 'b' })).toBe(false)
    expect(isSiderToggleShortcut({ ...base, ctrlKey: true, altKey: true, key: 'b' })).toBe(false)
    expect(
      isSiderToggleShortcut({
        ...base,
        ctrlKey: true,
        key: 'b',
        target: { tagName: 'INPUT' } as unknown as EventTarget
      })
    ).toBe(false)
    expect(
      isSiderToggleShortcut({
        ...base,
        ctrlKey: true,
        key: 'b',
        target: { tagName: 'DIV', isContentEditable: true } as unknown as EventTarget
      })
    ).toBe(false)
  })
})
