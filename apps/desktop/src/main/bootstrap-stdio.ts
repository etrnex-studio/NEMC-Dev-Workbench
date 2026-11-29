/** 以 --mcp-stdio 启动时的组合根：不开窗口、不占单实例锁，把 Agent 的标准输入输出转发给正在运行的工作台。 */
import { createReadStream } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { app } from 'electron'
import { BRIDGE_TOKEN_ENV, BRIDGE_URL_FLAG, MCP_PATH, runStdioBridge } from '@workbench/mcp-server'
import { MCP_INSTRUCTIONS, mcpServerInfo } from './modules/mcp'

const argValue = (flag: string): string | null =>
  process.argv.find((arg) => arg.startsWith(`${flag}=`))?.slice(flag.length + 1) ?? null

function isLoopbackMcpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw)
    return (
      parsed.protocol === 'http:' &&
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') &&
      parsed.pathname === MCP_PATH
    )
  } catch {
    return false
  }
}

export async function startStdioBridge(): Promise<void> {
  // 单独的数据目录，不与正在运行的工作台争用缓存与锁；桥不需要显卡
  app.setPath('userData', join(app.getPath('temp'), 'NEMC Workbench MCP Bridge'))
  app.disableHardwareAcceleration()
  const log = (text: string) => void process.stderr.write(`[nemc-workbench] ${text}\n`)
  const url = argValue(BRIDGE_URL_FLAG)
  if (!url || !isLoopbackMcpUrl(url)) {
    log(
      `无效的 ${BRIDGE_URL_FLAG}=<地址>（仅允许本机回环地址），请在工作台的“工具 › MCP 服务”页重新写入配置`
    )
    return app.exit(2)
  }
  // Electron 主进程里的 process.stdin 是空流，直接读文件描述符 0
  const lines = createInterface({ input: createReadStream('', { fd: 0 }), crlfDelay: Infinity })
  await runStdioBridge({
    url,
    token: process.env[BRIDGE_TOKEN_ENV] ?? '',
    lines,
    write: (line) => void process.stdout.write(`${line}\n`),
    log,
    fallback: { info: mcpServerInfo(app.getVersion()), instructions: MCP_INSTRUCTIONS }
  })
  app.exit(0)
}
