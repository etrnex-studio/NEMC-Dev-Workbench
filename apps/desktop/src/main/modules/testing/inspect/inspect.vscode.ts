/**
 * VS Code 调试附加配置：MCDK 设置里开启 ModPC 调试器后，把附加配置写入项目的 .vscode/launch.json
 * （格式见 MCDK 的 README）。同名配置替换，其余保留；文件含注释等无法解析时不改，让用户手动添加。
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { TestingCtx } from '../testing.ctx'

const NAME = 'Minecraft ModPC 调试器（NEMC Workbench）'
const WORKSPACE = '$' + '{workspaceFolder}'

function attachConfig(port: number) {
  return {
    name: NAME,
    type: 'debugpy',
    request: 'attach',
    connect: { host: 'localhost', port },
    pathMappings: [{ localRoot: WORKSPACE, remoteRoot: WORKSPACE }],
    justMyCode: false
  }
}

/** MCDK 设置写进配置的部分里，开启的 ModPC 调试器的端口；没开启时为 null。 */
export function modpcPort(config: Record<string, unknown>): number | null {
  const debuggerConfig = config['modpc_debugger'] as
    { enabled?: unknown; port?: unknown } | undefined
  return debuggerConfig?.enabled === true && typeof debuggerConfig.port === 'number'
    ? debuggerConfig.port
    : null
}

interface LaunchFile {
  version?: string
  configurations?: unknown[]
  [key: string]: unknown
}

export async function writeLaunchConfig(
  projectDir: string,
  port: number
): Promise<Result<{ path: string }>> {
  const file = join(projectDir, '.vscode', 'launch.json')
  const raw = await readFile(file, 'utf8').catch(() => null)
  let doc: LaunchFile = { version: '0.2.0', configurations: [] }
  if (raw !== null) {
    try {
      doc = JSON.parse(raw) as LaunchFile
    } catch {
      return fail('invalid', 'launch.json 含注释或格式无法自动合并，请手动添加调试配置', {
        code: 'launch_unparsable'
      })
    }
  }
  const others = (Array.isArray(doc.configurations) ? doc.configurations : []).filter(
    (c) => (c as { name?: unknown } | null)?.name !== NAME
  )
  const next = {
    ...doc,
    version: doc.version ?? '0.2.0',
    configurations: [...others, attachConfig(port)]
  }
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
  return ok({ path: file })
}

/** 按 MCDK 设置里 ModPC 调试器的端口，把附加配置写进项目的 launch.json；调试器没开启时失败。 */
export async function writeDebugConfig(
  ctx: TestingCtx,
  projectId: string
): Promise<Result<{ path: string }>> {
  const port = modpcPort((await ctx.deps.mcdk.launch()).config)
  if (port === null) {
    return fail('invalid', '请先在 MCDK 设置中开启 ModPC 调试器', { code: 'debugger_off' })
  }
  const project = await ctx.deps.projects.packsOf(projectId)
  return isOk(project) ? writeLaunchConfig(project.value.dir, port) : project
}
