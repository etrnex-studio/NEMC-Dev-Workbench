import { app } from 'electron'
import { BRIDGE_FLAG } from '@workbench/mcp-server'
import { bootstrap } from './bootstrap'
import { startStdioBridge } from './bootstrap-stdio'

// 带 --mcp-stdio 启动时只做 MCP 的 stdio 桥（给 Claude Desktop 等只支持本地命令的 Agent）
const start = process.argv.includes(BRIDGE_FLAG) ? startStdioBridge : bootstrap
// 启动阶段的异常写到标准错误后退出，不留下没有窗口的进程
start().catch((error: unknown) => {
  const text = error instanceof Error ? (error.stack ?? error.message) : String(error)
  process.stderr.write(`启动失败：${text}\n`)
  app.exit(1)
})
