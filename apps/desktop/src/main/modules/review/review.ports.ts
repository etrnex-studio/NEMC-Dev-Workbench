/** review 模块的依赖：项目的上传布局投影、Python 环境、资源库与存储位置都由组合根以端口注入。 */
import type { Result } from '@workbench/shared'
import type { ProjectUploadPlan } from '@workbench/workspace-core'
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

export interface ReviewDeps {
  readonly projects: {
    /** 生成与上传包 100% 同源的上传布局投影；signal 中止时尽快停下。 */
    prepareReviewPlan(id: string, signal?: AbortSignal): Promise<Result<ProjectUploadPlan>>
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
  /** 随应用发布的启动脚本。 */
  readonly launcher: string
  readonly publish: (progress: ReviewProgress) => void
  readonly openInEditor: (dir: string, file: string, line: number) => Promise<Result<null>>
  /** 用系统文件管理器打开目录。 */
  readonly openPath: (path: string) => Promise<void>
  readonly logger: Logger
}
