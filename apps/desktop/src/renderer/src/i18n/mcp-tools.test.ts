import { describe, expect, it } from 'vitest'
import enMcp from './locales/mcp.en-US'
import zhMcp from './locales/mcp.zh-CN'

/** 主进程 MCP 工具的定义文件，按原文读取（渲染进程不能导入主进程代码）。 */
const sources = import.meta.glob<string>('../../../main/modules/mcp/tools/**/*.tools.ts', {
  query: '?raw',
  import: 'default',
  eager: true
})

const toolNames = (): string[] =>
  Object.values(sources).flatMap((text) =>
    [...text.matchAll(/^\s+name: '([a-z0-9_]+)',$/gm)].map((m) => m[1] ?? '')
  )

describe('MCP 工具的界面文本', () => {
  it('每个工具在设置页都有名称与说明，没有多余的条目', () => {
    const names = toolNames().sort()
    expect(names.length).toBeGreaterThan(20)
    expect(Object.keys(zhMcp.toolNames).sort()).toEqual(names)
    expect(Object.keys(enMcp.toolNames).sort()).toEqual(names)
  })
})
