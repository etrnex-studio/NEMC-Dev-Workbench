import { describe, expect, it, vi } from 'vitest'
import type { Router } from 'vue-router'
import zhCN from '../../i18n/locales/zh-CN'
import { buildPageItems } from './palette-pages'

function lookup(obj: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((cur, seg) => {
    if (cur && typeof cur === 'object' && seg in cur) {
      return (cur as Record<string, unknown>)[seg]
    }
    return undefined
  }, obj)
}

describe('palette-pages', () => {
  it('所有页面与深层标签的文案键都在 zh-CN 中存在且唯一', () => {
    const push = vi.fn()
    const router = { push } as unknown as Router
    const items = buildPageItems((key) => {
      const val = lookup(zhCN as unknown as Record<string, unknown>, key)
      expect(typeof val, `missing i18n key: ${key}`).toBe('string')
      expect((val as string).length, `empty i18n key: ${key}`).toBeGreaterThan(0)
      return val as string
    }, router)

    const ids = items.map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toContain('page:settings-tools')
    expect(ids).toContain('page:devdocs-new-api')

    const tools = items.find((item) => item.id === 'page:settings-tools')
    tools?.run()
    expect(push).toHaveBeenCalledWith({ name: 'settings', query: { tab: 'tools' } })
  })
})
