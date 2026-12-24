/** 文本选择模式应用与设置仓库多窗口同步单测。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ok } from '@workbench/shared'
import type { AppSettings, AppSettingsPatch } from '../../../shared/dto/settings'
import { applyUiTextSelection } from './tokens'

const invokeMock = vi.fn()
const listeners = new Map<string, (payload: unknown) => void>()

vi.mock('../ipc/invoke', () => ({
  invoke: (...args: unknown[]) => invokeMock(...args)
}))

vi.mock('../ipc/client', () => ({
  subscribe: (channel: string, handler: (payload: unknown) => void) => {
    listeners.set(channel, handler)
    return () => listeners.delete(channel)
  }
}))

vi.mock('../i18n', () => ({
  applyLocale: vi.fn().mockResolvedValue(undefined)
}))

const sampleSettings: AppSettings = {
  locale: 'zh-CN',
  theme: 'dark',
  uiTextSelection: 'desktop',
  gitPath: null,
  libraryPath: null,
  devpackDownloadDir: null,
  devpackLaunchArgs: '',
  mcdkPath: null,
  tracyPath: null,
  pythonPath: null,
  storageRoot: null,
  projectStorage: {},
  updates: { autoCheck: true, prerelease: false },
  devpacks: { autoCheck: true, betaCheck: true, autoCleanup: false, keepCount: 3 }
}

describe('applyUiTextSelection 与 useSettingsStore 同步', () => {
  const prevDoc = globalThis.document
  const prevWindow = globalThis.window

  beforeEach(() => {
    invokeMock.mockReset()
    listeners.clear()
    setActivePinia(createPinia())
    Object.defineProperty(globalThis, 'window', {
      value: {
        matchMedia: () => ({
          matches: true,
          addEventListener: vi.fn()
        })
      },
      configurable: true,
      writable: true
    })
  })

  afterEach(() => {
    Object.defineProperty(globalThis, 'document', {
      value: prevDoc,
      configurable: true,
      writable: true
    })
    Object.defineProperty(globalThis, 'window', {
      value: prevWindow,
      configurable: true,
      writable: true
    })
  })

  it('将 desktop / free 模式写入根节点 data-ui-selection 属性', () => {
    const dataset: Record<string, string | undefined> = {}
    Object.defineProperty(globalThis, 'document', {
      value: { documentElement: { dataset } },
      configurable: true,
      writable: true
    })

    applyUiTextSelection('desktop')
    expect(dataset['uiSelection']).toBe('desktop')

    applyUiTextSelection('free')
    expect(dataset['uiSelection']).toBe('free')
  })

  it('useSettingsStore 默认 desktop，支持 load / update 及 settings:changed 跨窗口同步', async () => {
    const { useSettingsStore } = await import('../stores/settings.store')
    const store = useSettingsStore()
    expect(store.uiTextSelection).toBe('desktop')

    invokeMock.mockResolvedValueOnce(ok(sampleSettings))
    await store.load()
    expect(store.uiTextSelection).toBe('desktop')

    const updated: AppSettings = { ...sampleSettings, uiTextSelection: 'free' }
    invokeMock.mockResolvedValueOnce(ok(updated))
    const patch: AppSettingsPatch = { uiTextSelection: 'free' }
    await store.update(patch)
    expect(invokeMock).toHaveBeenLastCalledWith('settings:update', { uiTextSelection: 'free' })
    expect(store.uiTextSelection).toBe('free')

    // 模拟另一窗口通过 settings:changed 广播切回 desktop
    listeners.get('settings:changed')?.({ ...updated, uiTextSelection: 'desktop' })
    await Promise.resolve()
    expect(store.uiTextSelection).toBe('desktop')
  })
})
