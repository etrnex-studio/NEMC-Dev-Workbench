/** 环境中的模块：安装时传给 pip 的参数，以及探测结果到界面状态的映射。 */
import type { PythonModule, PythonModuleId } from '../../../shared/dto/python-env'
import { sameMinor, type ModuleProbe } from './python-env.probe'

/** 模拟审查按这两个版本校准；其他版本只提示，不阻止使用。 */
const PYLINT = { version: '1.9.5', astroid: '1.6.6' } as const
/** 存根，装最新版。 */
const SDK = 'mc-netease-sdk'

interface ModuleSpec {
  readonly name: string
  readonly target: string | null
  /** `-m pip` 之后的参数。 */
  readonly pipArgs: readonly string[]
}

export const MODULES: Readonly<Record<PythonModuleId, ModuleSpec>> = {
  pylint: {
    name: 'pylint',
    target: PYLINT.version,
    pipArgs: ['install', `pylint==${PYLINT.version}`, `astroid==${PYLINT.astroid}`]
  },
  sdk: { name: SDK, target: null, pipArgs: ['install', '--upgrade', SDK] }
}

type ModuleFields = Pick<PythonModule, 'state'> & Partial<Pick<PythonModule, 'version' | 'error'>>

function moduleOf(id: PythonModuleId, fields: ModuleFields): PythonModule {
  const { name, target } = MODULES[id]
  return { id, name, target, version: null, error: null, ...fields }
}

/** 不是可用的 2.7 时无法检测。 */
export const unknownModules = (): PythonModule[] => [
  moduleOf('pylint', { state: 'unknown' }),
  moduleOf('sdk', { state: 'unknown' })
]

/** pylint 运行失败（例如缺少依赖）也算没有安装，原因放进 error。 */
export function pylintModule(probe: ModuleProbe): PythonModule {
  if (probe.kind === 'found') {
    const state = sameMinor(probe.version, PYLINT.version) ? 'installed' : 'outdated'
    return moduleOf('pylint', { state, version: probe.version })
  }
  return moduleOf('pylint', {
    state: 'missing',
    error: probe.kind === 'failed' ? probe.error : null
  })
}

/** 没有 pip 时 pip show 无法运行，状态未知。 */
export function sdkModule(probe: ModuleProbe): PythonModule {
  switch (probe.kind) {
    case 'found':
      return moduleOf('sdk', { state: 'installed', version: probe.version })
    case 'absent':
      return moduleOf('sdk', { state: 'missing' })
    case 'noPip':
      return moduleOf('sdk', { state: 'unknown' })
    case 'failed':
      return moduleOf('sdk', { state: 'unknown', error: probe.error })
  }
}

/** pip show 的结果说明了 pip 本身在不在；其他失败时无法判断。 */
export function pipOf(probe: ModuleProbe): boolean | null {
  if (probe.kind === 'noPip') return false
  return probe.kind === 'failed' ? null : true
}
