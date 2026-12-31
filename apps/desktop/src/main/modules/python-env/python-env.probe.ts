/** 探测一个解释器：是不是 Python 2.7（任意 2.7.x），pylint 能否运行，pip 登记的包版本。 */
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { removeTemp } from '../../infra/fs-tree'
import type { ProcessResult, ProcessRunner, StreamingRunner } from '../../infra/process-runner'

/** 在里面运行解释器的空目录与空的 pylint 配置。 */
export interface WorkDir {
  readonly cwd: string
  readonly rcfile: string
}

/** 要探测的解释器，以及运行它的方式与目录。 */
export interface Interpreter {
  readonly run: ProcessRunner
  readonly path: string
  readonly dir: WorkDir
}

/** 一个模块的探测结果：版本、没有安装、没有 pip，或其他失败（输出的最后一行）。 */
export type ModuleProbe =
  | { readonly kind: 'found'; readonly version: string; readonly astroidVersion?: string | null }
  | { readonly kind: 'absent' }
  | { readonly kind: 'noPip' }
  | { readonly kind: 'failed'; readonly error: string | null }

// Python 2 把 --version 打到 stderr，改用两个大版本都能运行的一行代码
const VERSION_CODE = "import sys; print('%d.%d.%d' % sys.version_info[:3])"
/** -E：忽略 PYTHON* 环境变量（指向 Python 3 的 PYTHONPATH、PYTHONHOME 会让 2.7 无法启动）。 */
export const ISOLATED = '-E'
const PYTHON_TIMEOUT = 5000
/** 第一次导入 astroid、pip 较慢。 */
const MODULE_TIMEOUT = 20_000
const MAX_ERROR = 200

/** 输出以“No module named <名称>”结尾：模块本身不存在。 */
export const noModule = (name: string): RegExp =>
  new RegExp(`No module named ['"]?${name}['"]?\\s*$`, 'm')

/**
 * 在新建的空临时目录里执行，结束后删除。pylint 会读当前目录及上级目录、用户目录的配置并执行其中的
 * init-hook，-m 与 -c 也会先从当前目录导入，所以从不在项目目录里运行。
 */
/** 系统临时目录下工作目录的名称前缀。 */
export const WORK_DIR_PREFIX = 'nw-python-'

export async function inWorkDir<T>(task: (dir: WorkDir) => Promise<T>): Promise<T> {
  const cwd = await mkdtemp(join(tmpdir(), WORK_DIR_PREFIX))
  const rcfile = join(cwd, 'pylintrc')
  try {
    await writeFile(rcfile, '')
    return await task({ cwd, rcfile })
  } finally {
    await removeTemp(cwd)
  }
}

/** 一行 `x.y.z` → 版本；没有时为 null。 */
export function parsePythonVersion(output: string): string | null {
  const match = /^(\d+)\.(\d+)\.(\d+)\s*$/m.exec(output)
  return match ? `${match[1]}.${match[2]}.${match[3]}` : null
}

export const isPython27 = (version: string): boolean => version.startsWith('2.7.')

const DOTTED = /\d+(?:\.\d+)+/

export interface PylintVersions {
  readonly pylint: string
  readonly astroid: string | null
}

/** `--version` 的输出：`pylint 1.9.3,`（经 -m 运行时为 `__main__.py 1.9.3,`），下一行 `astroid 1.6.5`。 */
export function parsePylintVersions(output: string): PylintVersions | null {
  const lines = output.split(/\r?\n/).map((line) => line.trim())
  const at = lines.findIndex((line) => /^astroid\s+\d/.test(line))
  if (at < 1) return null
  const pylint = DOTTED.exec(lines[at - 1] ?? '')?.[0] ?? null
  if (!pylint) return null
  const astroid = DOTTED.exec(lines[at] ?? '')?.[0] ?? null
  return { pylint, astroid }
}

/** 只取 pylint 版本号；保持既有调用方兼容。 */
export function parsePylintVersion(output: string): string | null {
  return parsePylintVersions(output)?.pylint ?? null
}

/** `pip show` 的 `Version: 1.2.3` 行。 */
export function parsePipShow(output: string): string | null {
  return /^Version:[ \t]*(\S+)[ \t]*\r?$/m.exec(output)?.[1] ?? null
}

export async function pythonVersionOf({ run, path, dir }: Interpreter): Promise<string | null> {
  const result = await run(path, [ISOLATED, '-c', VERSION_CODE], {
    cwd: dir.cwd,
    timeoutMs: PYTHON_TIMEOUT
  })
  return result.code === 0 ? parsePythonVersion(result.stdout) : null
}

const outputOf = (result: ProcessResult): string => `${result.stdout}\n${result.stderr}`

/** 输出的最后一行，用来说明失败原因。 */
function lastLine(result: ProcessResult): string | null {
  const last = outputOf(result)
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .at(-1)
    ?.trim()
  return last ? last.slice(0, MAX_ERROR) : null
}

/** PYLINTRC、PYLINTHOME 指向临时目录：不读任何已有的 pylintrc。 */
export const isolatedEnv = (dir: WorkDir): Record<string, string> => ({
  PYLINTRC: dir.rcfile,
  PYLINTHOME: dir.cwd
})

/** 隔离运行的选项；工作目录与环境变量由 runIsolated 决定。 */
export interface IsolatedOptions {
  readonly timeoutMs: number
  readonly signal?: AbortSignal
  readonly onOutput?: (line: string) => void
}

/** 与检测相同的隔离运行：-E、新建的空工作目录，PYLINTRC 与 PYLINTHOME 指向它；结束后删除。 */
export const runIsolated = (
  { stream, python }: { readonly stream: StreamingRunner; readonly python: string },
  args: readonly string[],
  options: IsolatedOptions
): Promise<ProcessResult> =>
  inWorkDir((dir) =>
    stream(python, [ISOLATED, ...args], { ...options, cwd: dir.cwd, env: isolatedEnv(dir) })
  )

const runModule = ({ run, path, dir }: Interpreter, args: readonly string[]) =>
  run(path, [ISOLATED, '-m', ...args], {
    cwd: dir.cwd,
    timeoutMs: MODULE_TIMEOUT,
    env: isolatedEnv(dir)
  })

/** 显式指定空配置并隔离环境变量，见 isolatedEnv。 */
export async function pylintOf(py: Interpreter): Promise<ModuleProbe> {
  const result = await runModule(py, ['pylint', `--rcfile=${py.dir.rcfile}`, '--version'])
  const parsed = result.code === 0 ? parsePylintVersions(result.stdout) : null
  if (parsed) {
    return { kind: 'found', version: parsed.pylint, astroidVersion: parsed.astroid }
  }
  if (noModule('pylint').test(outputOf(result))) return { kind: 'absent' }
  return { kind: 'failed', error: lastLine(result) }
}

/** 只读 pip 登记的元数据，不导入包本身。没有这个包时 pip 以 1 退出，新版另有一行 not found，旧版没有输出。 */
export async function pipShowOf(py: Interpreter, name: string): Promise<ModuleProbe> {
  const result = await runModule(py, ['pip', 'show', name])
  const version = result.code === 0 ? parsePipShow(result.stdout) : null
  if (version) return { kind: 'found', version }
  const output = outputOf(result)
  if (noModule('pip').test(output)) return { kind: 'noPip' }
  if (result.code === 1 && (/Package\(s\) not found/i.test(output) || !output.trim())) {
    return { kind: 'absent' }
  }
  return { kind: 'failed', error: lastLine(result) }
}
