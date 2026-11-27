/** 启动开发包：额外参数的拆分与检查，以及启动命令的组装（不经 shell，不带账号与遥测参数）。 */
import { join } from 'node:path'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { DevPackVersion } from '../../../shared/dto/devpacks'
import { EXECUTABLE } from './devpacks.manifest'

const MAX_ARGS = 32
const MAX_TEXT = 2000
// 官方工作站用这些参数传账号与统计信息，工作台不传，也不允许用户经额外参数传入
const RESERVED = /^"?dc_/i

const badArgs = (message: string) => fail('invalid', message, { code: 'bad_args' })

/** 按空白拆分；双引号内的空白保留，引号本身去掉。不支持转义。 */
export function parseLaunchArgs(text: string): Result<string[]> {
  if (text.length > MAX_TEXT) return badArgs(`额外参数不能超过 ${MAX_TEXT} 个字符`)
  const args: string[] = []
  let current = ''
  let quoted = false
  let started = false
  for (const char of text) {
    if (char === '"') {
      quoted = !quoted
      started = true
    } else if (/\s/.test(char) && !quoted) {
      if (started) args.push(current)
      current = ''
      started = false
    } else {
      current += char
      started = true
    }
  }
  if (quoted) return badArgs('额外参数中的引号没有成对')
  if (started) args.push(current)
  if (args.length > MAX_ARGS) return badArgs(`额外参数最多 ${MAX_ARGS} 个`)
  if (args.some((arg) => RESERVED.test(arg))) return badArgs('不能传入 dc_ 开头的账号或统计参数')
  return ok(args)
}

export interface LaunchCommand {
  readonly exe: string
  readonly cwd: string
  readonly args: readonly string[]
  readonly version: string
}

/** 组装启动命令：工作目录为版本目录，先放调用方的参数，再放用户的额外参数。 */
export function launchCommand(
  version: DevPackVersion,
  input: { extraArgs: string; leading: readonly string[] }
): Result<LaunchCommand> {
  if (version.status === 'incomplete') {
    return fail('invalid', `开发包 ${version.version} 缺少文件，请先校验或重新下载`, {
      code: 'incomplete',
      params: { version: version.version }
    })
  }
  const extra = parseLaunchArgs(input.extraArgs)
  if (!isOk(extra)) return extra
  return ok({
    exe: join(version.path, EXECUTABLE),
    cwd: version.path,
    args: [...input.leading, ...extra.value],
    version: version.version
  })
}
