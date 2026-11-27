import { describe, expect, it } from 'vitest'
import zhCN from './locales/zh-CN'

// 由 Vite 在测试时读入全部渲染进程源码（原文）
const sources = import.meta.glob<string>(['../**/*.vue', '../**/*.ts', '!../**/*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true
})

const lookup = (key: string): unknown =>
  key
    .split('.')
    .reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], zhCN)

describe('界面文本的键', () => {
  it('代码中写死的 t() 键都能在源语言中找到', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(50)
    // 只检查字面量键；拼接出来的键（如状态映射）由各自的类型约束
    const pattern = /\bt\(\s*'([a-zA-Z][\w.]*)'/g
    const missing = Object.entries(sources).flatMap(([file, text]) =>
      [...text.matchAll(pattern)]
        .map((m) => m[1] ?? '')
        .filter((key) => {
          const value = lookup(key)
          return key.includes('.') && typeof value !== 'string' && !Array.isArray(value)
        })
        .map((key) => `${file}: ${key}`)
    )
    expect(missing).toEqual([])
  })
})
