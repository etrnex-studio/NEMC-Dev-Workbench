import { describe, expect, it } from 'vitest'
import enCodes from './locales/errors.en-US'
import zhCodes from './locales/errors.zh-CN'

/** 主进程与平台接口包的源码（不含测试与演示数据），按原文读取。 */
const sources = {
  ...import.meta.glob<string>(['../../../main/**/*.ts', '!**/*.test.ts', '!**/__fixtures__/**'], {
    query: '?raw',
    import: 'default',
    eager: true
  }),
  ...import.meta.glob<string>(
    ['../../../../../../packages/nemc-api/src/**/*.ts', '!**/*.test.ts', '!**/demo/**'],
    { query: '?raw', import: 'default', eager: true }
  )
}

/** 不需要本地化说明的失败码：取消不提示；平台、Git 与工具的业务拒绝显示原文；早先记下的文字原因。 */
const SHOWN_AS_IS = new Set([
  'cancelled',
  'text',
  'git_failed',
  'item_not_found',
  'no_token',
  'price_type_unavailable'
])

/** 拼出来的失败码（mcdk_exit_<退出码>）。 */
const COMPOSED = ['2', '3', '4', '5', '6', '7'].map((n) => `mcdk_exit_${n}`)

function literalCodes(): Set<string> {
  const codes = new Set<string>(COMPOSED)
  for (const text of Object.values(sources)) {
    for (const m of text.matchAll(/\bcode:\s*'([\w-]+)'/g)) codes.add(m[1] ?? '')
    for (const m of text.matchAll(/\bbad\([^)]*?,\s*'([\w-]+)'/g)) codes.add(m[1] ?? '')
  }
  for (const code of SHOWN_AS_IS) codes.delete(code)
  return codes
}

describe('失败码的说明', () => {
  it('主进程与平台接口给出的每个失败码都有本地化说明', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(50)
    const missing = [...literalCodes()].filter((code) => !(code in zhCodes))
    expect(missing).toEqual([])
  })

  it('英文说明与中文的键一致，占位符相同', () => {
    expect(Object.keys(enCodes).sort()).toEqual(Object.keys(zhCodes).sort())
    const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    for (const [key, zh] of Object.entries(zhCodes)) {
      expect(names(enCodes[key as keyof typeof enCodes]), key).toEqual(names(zh))
    }
  })
})
