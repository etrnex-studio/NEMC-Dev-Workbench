/** 探测一个 mcdk.exe：版本号（`-v`），读不出时按命令行能力判断；以及多开与性能分析所需的组件。 */
import { compareVersions } from '@workbench/shared'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { McdkState } from '../../../shared/dto/mcdk'
import type { ProcessRunner } from '../../infra/process-runner'
import { MINIMUM_MCDK, parseMcdkVersion } from './mcdk.version'
import { isFile } from '../../infra/fs-probe'

export interface Probe {
  readonly state: Exclude<McdkState, 'missing'>
  readonly version: string | null
  readonly lane: boolean
  readonly profiler: boolean
}

/** 在空的临时目录里运行，读不到任何工程配置；旧版本进入交互模式时按超时结束。 */
const PROBE = { timeoutMs: 4000, cwd: tmpdir() }

/** 没有 `-v` 的版本：`help run` 里有 `--session` 说明已有自动化命令行（不低于 1.6.5）。 */
async function byCapability(run: ProcessRunner, path: string): Promise<Probe['state']> {
  const help = await run(path, ['help', 'run'], PROBE)
  if (help.error === 'not_found' || help.error === 'failed') return 'invalid'
  return help.stdout.includes('--session') ? 'unknown' : 'outdated'
}

export async function probeMcdk(run: ProcessRunner, path: string): Promise<Probe> {
  const dir = dirname(path)
  const [lane, profiler] = await Promise.all([
    isFile(join(dir, 'mcdev-lane-shim.dll')),
    isFile(join(dir, 'mcdev-tracy-bridge.dll'))
  ])
  if (!(await isFile(path))) return { state: 'invalid', version: null, lane, profiler }
  // 多开组件从 1.6.5 起随附；没有它的是更早的版本，不运行（无参数或不认识的参数会交互式启动游戏）
  if (!lane) return { state: 'outdated', version: null, lane, profiler }
  const result = await run(path, ['-v'], PROBE)
  const version = result.code === 0 ? parseMcdkVersion(result.stdout) : null
  if (version) {
    const state = compareVersions(version, MINIMUM_MCDK) < 0 ? 'outdated' : 'found'
    return { state, version, lane, profiler }
  }
  return { state: await byCapability(run, path), version: null, lane, profiler }
}
