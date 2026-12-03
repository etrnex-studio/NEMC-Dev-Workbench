/** ACP 子进程启动器：无 shell 启动原生 ACP CLI 或官方 ACP 桥接包，并包装为 SDK 的 ndJsonStream。 */
import { spawn, type ChildProcess } from 'node:child_process'
import { access, constants } from 'node:fs/promises'
import { delimiter, dirname, extname, isAbsolute, join } from 'node:path'
import { Readable, Writable } from 'node:stream'
import { ndJsonStream, type Stream } from '@agentclientprotocol/sdk'
import { fail, ok, type Result } from '@workbench/shared'
import { resolveCmdNodeTarget } from './fs-probe'

interface AcpSpawnInput {
  readonly command: string | null
  readonly args: readonly string[]
  readonly bridgePackage: string | null
  readonly cwd: string
}

export interface AcpProcessHandle {
  readonly stream: Stream
  readonly exited: Promise<number | null>
  recentStderr(): string
  kill(): void
}

export type AcpSpawner = (input: AcpSpawnInput) => Promise<Result<AcpProcessHandle>>

const exists = (file: string): Promise<boolean> =>
  access(file, process.platform === 'win32' ? constants.F_OK : constants.X_OK).then(
    () => true,
    () => false
  )

function filterAcpEnv(source: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const filtered: Record<string, string> = {}
  for (const [key, value] of Object.entries(source)) {
    if (typeof value !== 'string') continue
    const upper = key.toUpperCase()
    if (upper.startsWith('ELECTRON_') || upper === 'NEMC_MCP_TOKEN' || upper === 'MCWB_MCP_TOKEN') {
      continue
    }
    filtered[key] = value
  }
  return filtered
}

async function findInPath(names: readonly string[]): Promise<string | null> {
  const pathKey = Object.keys(process.env).find((k) => k.toLowerCase() === 'path') ?? 'PATH'
  const dirs = (process.env[pathKey] ?? '')
    .split(delimiter)
    .filter((dir) => Boolean(dir) && isAbsolute(dir))
  for (const name of names) {
    for (const dir of dirs) {
      const full = join(dir, name)
      if (await exists(full)) return full
    }
  }
  return null
}

function killChildTree(child: ChildProcess): void {
  if (process.platform === 'win32' && typeof child.pid === 'number') {
    try {
      const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
        shell: false,
        detached: true
      })
      killer.on('error', () => undefined)
      killer.unref()
    } catch {
      // taskkill 不可用时回退到直接终止主进程句柄。
    }
  }
  if (!child.killed) child.kill()
}

type ResolvedCommand = { readonly file: string; readonly args: readonly string[] }

async function resolveDirectCommand(
  command: string,
  args: readonly string[]
): Promise<Result<ResolvedCommand>> {
  const ext = extname(command).toLowerCase()
  if (process.platform !== 'win32' || (ext !== '.cmd' && ext !== '.bat')) {
    return ok({ file: command, args })
  }
  const jsTarget = await resolveCmdNodeTarget(command)
  const nodeBin = await findInPath(['node.exe'])
  if (jsTarget && nodeBin) return ok({ file: nodeBin, args: [jsTarget, ...args] })
  return fail('invalid', `无法无 shell 解析脚本入口：${command}`, { code: 'agent_acp_not_found' })
}

async function resolveBridgeCommand(
  bridgePackage: string,
  args: readonly string[]
): Promise<Result<ResolvedCommand>> {
  if (process.platform === 'win32') {
    const nodeBin = await findInPath(['node.exe'])
    const npxJs = nodeBin
      ? join(dirname(nodeBin), 'node_modules', 'npm', 'bin', 'npx-cli.js')
      : null
    if (nodeBin && npxJs && (await exists(npxJs))) {
      return ok({ file: nodeBin, args: [npxJs, '-y', bridgePackage, ...args] })
    }
    return fail('invalid', `未找到 Node/npx，无法拉起官方 ACP 桥接包 ${bridgePackage}`, {
      code: 'agent_acp_not_found'
    })
  }
  const npxBin = await findInPath(['npx'])
  return npxBin
    ? ok({ file: npxBin, args: ['-y', bridgePackage, ...args] })
    : fail('invalid', `未找到 npx，无法拉起官方 ACP 桥接包 ${bridgePackage}`, {
        code: 'agent_acp_not_found'
      })
}

async function resolveExecutable(input: AcpSpawnInput): Promise<Result<ResolvedCommand>> {
  if (input.command) return resolveDirectCommand(input.command, input.args)
  if (input.bridgePackage) return resolveBridgeCommand(input.bridgePackage, input.args)
  return fail('invalid', '未找到可用的 ACP 可执行文件，请在“Agent 工具”页检查路径或安装桥接包', {
    code: 'agent_acp_not_found'
  })
}

export const spawnAcpProcess: AcpSpawner = async (input) => {
  const resolved = await resolveExecutable(input)
  if (resolved.kind !== 'ok') return resolved
  const child = spawn(resolved.value.file, [...resolved.value.args], {
    cwd: input.cwd,
    env: filterAcpEnv(process.env),
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
    shell: false
  })
  // 防止子进程快速退出时写入 stdin 触发未捕获的 EPIPE。
  child.stdin.on('error', () => undefined)
  const stderrLines: string[] = []
  child.stderr.on('data', (chunk: Buffer) => {
    const lines = chunk.toString('utf8').split(/\r?\n/).filter(Boolean)
    stderrLines.push(...lines)
    if (stderrLines.length > 30) stderrLines.splice(0, stderrLines.length - 30)
  })
  const exited = new Promise<number | null>((resolveExit) => {
    child.once('error', () => resolveExit(null))
    child.once('close', (code) => resolveExit(code))
  })
  const stream = ndJsonStream(
    Writable.toWeb(child.stdin) as WritableStream<Uint8Array>,
    Readable.toWeb(child.stdout) as ReadableStream<Uint8Array>
  )
  let terminated = false
  return ok({
    stream,
    exited,
    recentStderr: () => stderrLines.join('\n'),
    kill() {
      if (terminated) return
      terminated = true
      killChildTree(child)
    }
  })
}
