/** 本机 Agent CLI 可执行路径探测与安全版本检查（不经 shell 执行）。 */
import { access, constants } from 'node:fs/promises'
import { extname, posix, win32 } from 'node:path'
import { resolveCmdNodeTarget } from '../../../infra/fs-probe'
import type { ProcessRunner } from '../../../infra/process-runner'

export interface CliProber {
  /** 在 PATH 与补充目录中查找命令；优先返回可直接执行的二进制路径。 */
  locate(commands: readonly string[], extraDirs: readonly string[]): Promise<string | null>
  /** 不经 shell 探测 CLI 版本，返回首行精简文本；不可用或失败时返回 null。 */
  probeVersion(file: string, versionArgs: readonly string[]): Promise<string | null>
}

interface CliProberDeps {
  readonly run: ProcessRunner
  readonly platform?: NodeJS.Platform
  readonly env?: Readonly<Record<string, string | undefined>>
  readonly exists?: (file: string) => Promise<boolean>
}

const VERSION_TIMEOUT_MS = 4_000
const MAX_VERSION_LEN = 48

const defaultExists = (file: string, platform: NodeJS.Platform): Promise<boolean> =>
  access(file, platform === 'win32' ? constants.F_OK : constants.X_OK).then(
    () => true,
    () => false
  )

function candidatesFor(command: string, platform: NodeJS.Platform): readonly string[] {
  if (platform !== 'win32') return [command]
  if (command.toLowerCase() === 'node') return ['node.exe']
  return [`${command}.exe`, `${command}.cmd`]
}

function normalizeVersionText(stdout: string, stderr: string): string | null {
  const raw = (stdout || stderr)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean)
  if (!raw) return null
  const clean = raw.replace(/\s+/g, ' ')
  return clean.length > MAX_VERSION_LEN ? `${clean.slice(0, MAX_VERSION_LEN - 1)}…` : clean
}

function buildCandidatePaths(
  commands: readonly string[],
  dirs: readonly string[],
  platform: NodeJS.Platform
): string[] {
  const pathApi = platform === 'win32' ? win32 : posix
  const uniqueDirs = [...new Set(dirs.filter((dir) => Boolean(dir) && pathApi.isAbsolute(dir)))]
  return commands.flatMap((cmd) =>
    candidatesFor(cmd, platform).flatMap((name) => uniqueDirs.map((dir) => pathApi.join(dir, name)))
  )
}

export function createCliProber(deps: CliProberDeps): CliProber {
  const platform = deps.platform ?? process.platform
  const env = deps.env ?? process.env
  const exists = deps.exists ?? ((f: string) => defaultExists(f, platform))
  const run = deps.run
  const pathApi = platform === 'win32' ? win32 : posix

  async function locate(
    commands: readonly string[],
    extraDirs: readonly string[]
  ): Promise<string | null> {
    const pathKey = Object.keys(env).find((k) => k.toLowerCase() === 'path') ?? 'PATH'
    const dirs = [...(env[pathKey] ?? '').split(pathApi.delimiter), ...extraDirs]
    for (const full of buildCandidatePaths(commands, dirs, platform)) {
      if (await exists(full)) return full
    }
    return null
  }

  async function probeVersion(
    file: string,
    versionArgs: readonly string[]
  ): Promise<string | null> {
    if (!file || !(await exists(file))) return null
    const ext = extname(file).toLowerCase()
    if (platform === 'win32' && (ext === '.cmd' || ext === '.bat')) {
      const targetJs = await resolveCmdNodeTarget(file)
      if (!targetJs) return null
      const nodeBin = await locate(['node'], [])
      if (!nodeBin) return null
      const res = await run(nodeBin, [targetJs, ...versionArgs], { timeoutMs: VERSION_TIMEOUT_MS })
      return res.error === null && res.code === 0
        ? normalizeVersionText(res.stdout, res.stderr)
        : null
    }
    const res = await run(file, versionArgs, { timeoutMs: VERSION_TIMEOUT_MS })
    return res.error === null && res.code === 0
      ? normalizeVersionText(res.stdout, res.stderr)
      : null
  }

  return { locate, probeVersion }
}

/** 仅用于无外部探测环境的占位探测实现。 */
export const noopCliProber: CliProber = {
  locate: async () => null,
  probeVersion: async () => null
}
