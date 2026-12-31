/** 环境中的模块：安装时传给 pip 的参数，以及探测结果到界面状态的映射。 */
import {
  PYLINT_CALIBRATION,
  type PythonModule,
  type PythonModuleId
} from '../../../shared/dto/python-env'
import type { ModuleProbe } from './python-env.probe'

/** 存根，装最新版。 */
const SDK = 'mc-netease-sdk'

interface ModuleSpec {
  readonly name: string
  readonly target: string | null
  readonly targetAstroid: string | null
  /** `-m pip` 之后的参数。 */
  readonly pipArgs: readonly string[]
}

export const MODULES: Readonly<Record<PythonModuleId, ModuleSpec>> = {
  pylint: {
    name: 'pylint',
    target: PYLINT_CALIBRATION.pylint,
    targetAstroid: PYLINT_CALIBRATION.astroid,
    pipArgs: [
      'install',
      `pylint==${PYLINT_CALIBRATION.pylint}`,
      `astroid==${PYLINT_CALIBRATION.astroid}`
    ]
  },
  sdk: { name: SDK, target: null, targetAstroid: null, pipArgs: ['install', '--upgrade', SDK] }
}

type ModuleFields = Pick<PythonModule, 'state'> &
  Partial<Pick<PythonModule, 'version' | 'error' | 'astroidVersion'>>

function moduleOf(id: PythonModuleId, fields: ModuleFields): PythonModule {
  const { name, target, targetAstroid } = MODULES[id]
  return {
    id,
    name,
    target,
    targetAstroid,
    version: null,
    astroidVersion: null,
    error: null,
    ...fields
  }
}

function isPylintCalibrated(pylintVersion: string, astroidVersion: string | null): boolean {
  if (pylintVersion !== PYLINT_CALIBRATION.pylint) return false
  return astroidVersion === null || astroidVersion === PYLINT_CALIBRATION.astroid
}

/** 不是可用的 2.7 时无法检测。 */
export const unknownModules = (): PythonModule[] => [
  moduleOf('pylint', { state: 'unknown' }),
  moduleOf('sdk', { state: 'unknown' })
]

/** pylint 运行失败（例如缺少依赖）也算没有安装，原因放进 error。 */
export function pylintModule(probe: ModuleProbe): PythonModule {
  if (probe.kind === 'found') {
    const astroidVersion = probe.astroidVersion ?? null
    const state = isPylintCalibrated(probe.version, astroidVersion) ? 'installed' : 'outdated'
    return moduleOf('pylint', { state, version: probe.version, astroidVersion })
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
