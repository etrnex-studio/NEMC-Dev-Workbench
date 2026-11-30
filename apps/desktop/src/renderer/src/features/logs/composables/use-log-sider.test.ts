import { ok } from '@workbench/shared'
import { effectScope } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  isLogSiderShortcut,
  readLogSiderCollapsed,
  useLogSider,
  writeLogSiderCollapsed
} from './use-log-sider'

const mocks = vi.hoisted(() => ({
  sider:
    vi.fn<
      (collapsed: boolean, resize?: boolean) => Promise<ReturnType<typeof ok<{ resized: boolean }>>>
    >()
}))

vi.mock('../logs-api', () => ({
  logsApi: {
    sider: (collapsed: boolean, resize?: boolean) => mocks.sider(collapsed, resize)
  }
}))

function fakeStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => void map.delete(k),
    setItem: (k, v) => void map.set(k, v)
  }
}

describe('useLogSider', () => {
  beforeEach(() => {
    mocks.sider.mockReset()
    mocks.sider.mockResolvedValue(ok({ resized: false }))
  })

  it('读写收起状态并在不可用存储上安全回退为展开', () => {
    const storage = fakeStorage()
    expect(readLogSiderCollapsed(storage)).toBe(false)
    writeLogSiderCollapsed(true, storage)
    expect(readLogSiderCollapsed(storage)).toBe(true)
    writeLogSiderCollapsed(false, storage)
    expect(readLogSiderCollapsed(storage)).toBe(false)
  })

  it('快捷键仅在 Ctrl/Cmd+B 且焦点不在输入控件时触发', () => {
    const base = { altKey: false, shiftKey: false, ctrlKey: true, metaKey: false, key: 'b' }
    expect(isLogSiderShortcut({ ...base, target: null })).toBe(true)
    expect(
      isLogSiderShortcut({ ...base, target: { tagName: 'INPUT' } as unknown as EventTarget })
    ).toBe(false)
    expect(
      isLogSiderShortcut({ ...base, target: { tagName: 'TEXTAREA' } as unknown as EventTarget })
    ).toBe(false)
    expect(isLogSiderShortcut({ ...base, shiftKey: true, target: null })).toBe(false)
  })

  it('收起先保留列宽等待离场后再缩窗口；展开先扩窗口再展示列表', async () => {
    const scope = effectScope()
    const sider = scope.run(() => useLogSider())
    if (!sider) throw new Error('scope')
    expect(sider.expanded.value).toBe(true)
    expect(sider.reserved.value).toBe(false)

    await sider.setExpanded(false)
    expect(sider.expanded.value).toBe(false)
    expect(sider.reserved.value).toBe(true)
    expect(mocks.sider).not.toHaveBeenCalled()

    await sider.afterLeave()
    expect(mocks.sider).toHaveBeenCalledWith(true, true)
    expect(sider.reserved.value).toBe(false)

    mocks.sider.mockClear()
    await sider.setExpanded(true)
    expect(mocks.sider).toHaveBeenCalledWith(false, true)
    expect(sider.expanded.value).toBe(true)
    scope.stop()
  })
})
