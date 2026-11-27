/** review 模块的依赖：项目的打包、Python 环境、资源库与存储位置都由组合根以端口注入。 */
import type { PackKind, ProjectType, Result } from '@workbench/shared'
import type { PythonEnvStatus } from '../../../shared/dto/python-env'
import type { ReviewProgress } from '../../../shared/dto/review'
import type { Logger } from '../../infra/logger'
import type { ProcessResult } from '../../infra/process-runner'

/** 隔离运行 Python 的选项（工作目录与环境变量由 Python 环境决定）。 */
interface PythonRunOptions {
  readonly timeoutMs: number
  readonly signal?: AbortSignal
  readonly onOutput?: (line: string) => void
}

/** 按推送的方式打出的上传包，以及打包时的项目内容（用于把包内路径映射回项目）。 */
export interface ReviewPackage {
  readonly type: ProjectType
  readonly packs: readonly { readonly path: string; readonly kind: PackKind }[]
  /** 世界目录（相对项目根）；不是世界类时为 null。 */
  readonly world: string | null
  readonly files: number
  readonly bytes: number
}

export interface ReviewDeps {
  readonly projects: {
    /** 打包到 target：upload 布局，不改写 UUID；signal 中止时尽快停下。 */
    packageForReview(
      id: string,
      target: string,
      signal?: AbortSignal
    ): Promise<Result<ReviewPackage>>
    /** 项目目录。 */
    dirOf(id: string): Promise<Result<string>>
  }
  /** 资源库的 tmp/，临时目录建在这里。 */
  readonly tmpRoot: () => Promise<Result<string>>
  /** 存储根目录；上次结果放在 review/<项目 ID>/last.json。 */
  readonly storageRoot: () => Promise<Result<string>>
  /** Python 环境：检测结果，以及用检测到的 2.7 隔离运行（没有可用的 2.7 时 error 为 not_found）。 */
  readonly python: {
    status(): Promise<PythonEnvStatus>
    runIsolated(args: readonly string[], options: PythonRunOptions): Promise<ProcessResult>
  }
  /** 解压（越界路径与额度限制，额度与打包的上限一致）；signal 中止时停下。 */
  readonly extract: (zip: string, dest: string, signal: AbortSignal) => Promise<Result<number>>
  /** 随应用发布的启动脚本。 */
  readonly launcher: string
  readonly publish: (progress: ReviewProgress) => void
  readonly openInEditor: (dir: string, file: string, line: number) => Promise<Result<null>>
  /** 用系统文件管理器打开目录。 */
  readonly openPath: (path: string) => Promise<void>
  readonly logger: Logger
}
