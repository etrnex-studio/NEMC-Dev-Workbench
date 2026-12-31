/** 模拟审查的 Python 环境：用户自己的 Python 2.7（任意 2.7.x）与其中的模块；工作台不附带，可经用户确认用其 pip 安装。 */

/** ready 2.7 与模块齐全；incomplete 是 2.7 但缺少模块或 pip；invalid 不是 2.7 或无法运行；missing 没找到。 */
type PythonEnvState = 'ready' | 'incomplete' | 'invalid' | 'missing'

/** pylint 用于脚本检查；sdk 为 mc-netease-sdk（存根）。 */
export type PythonModuleId = 'pylint' | 'sdk'

/** 模拟审查按这两个版本校准；其他版本只提示，不阻止使用。 */
export const PYLINT_CALIBRATION = { pylint: '1.9.3', astroid: '1.6.5' } as const

/** outdated 已安装但不是校准的版本；unknown 无法检测（没有可用的 2.7，或没有 pip）。 */
type PythonModuleState = 'installed' | 'outdated' | 'missing' | 'unknown'

export interface PythonModule {
  readonly id: PythonModuleId
  /** 包名。 */
  readonly name: string
  readonly version: string | null
  readonly state: PythonModuleState
  /** 检测失败时输出的最后一行；只是没有安装时为 null。 */
  readonly error: string | null
  /** 安装的固定版本；null 为最新版。 */
  readonly target: string | null
  /** pylint 同时解析到的 astroid 版本；其他模块或未解析到时为 null。 */
  readonly astroidVersion?: string | null
  /** pylint 配套校准的 astroid 版本；其他模块为 null。 */
  readonly targetAstroid?: string | null
}

export interface PythonEnvStatus {
  readonly state: PythonEnvState
  /** 解释器；missing 时为 null。 */
  readonly path: string | null
  /** custom 设置中指定；auto 自动检测。 */
  readonly source: 'custom' | 'auto' | null
  readonly pythonVersion: string | null
  /** 这个 2.7 有没有 pip；不是 2.7 或无法判断时为 null。 */
  readonly pip: boolean | null
  /** 固定为 pylint、sdk 的顺序；不是 2.7 时都为 unknown。 */
  readonly modules: readonly PythonModule[]
  readonly customPath: string | null
}

/** 安装模块或 pip 时的一行输出（第一行是运行的命令）。 */
export interface PythonInstallOutput {
  readonly line: string
}
