/**
 * 模拟审查：按推断的机审流程检查推送时会打出的包，规则与出处见 docs/architecture/review.md。
 * 只报告本地检查的结果，不代表能通过机审。
 */

import type { ReviewFinding, ReviewStage } from '@workbench/shared'

export { REVIEW_DOCS, REVIEW_STAGES } from '@workbench/shared'
export type { ReviewFinding, ReviewSeverity, ReviewStage } from '@workbench/shared'

export interface ReviewPythonInfo {
  /** ran 全部脚本检查；partial pylint 没有运行，只做了语法、导入与禁用调用；skipped 脚本检查没有做或没能完成。 */
  readonly state: 'ran' | 'partial' | 'skipped'
  /**
   * skipped、partial 的原因：no_python 没有可用的 Python 2.7，no_pylint、no_sdk 缺少模块，no_scripts 包里没有 .py，
   * lint_failed pylint 运行出错，timeout 超时，failed 启动脚本没能完成（详情在日志里）。
   */
  readonly reason:
    | 'no_python'
    | 'no_pylint'
    | 'no_sdk'
    | 'no_scripts'
    | 'lint_failed'
    | 'timeout'
    | 'failed'
    | null
  readonly pythonVersion: string | null
  readonly pylintVersion: string | null
  readonly astroidVersion?: string | null
  readonly expectedPylintVersion?: string | null
  readonly expectedAstroidVersion?: string | null
  readonly versionMismatch?: boolean
  readonly sdkVersion: string | null
  /** 检查的 .py 文件数。 */
  readonly files: number
}

export interface ReviewResult {
  readonly projectId: string
  /** 完成时间（毫秒时间戳）。 */
  readonly finishedAt: number
  readonly durationMs: number
  /** 按平台的方式（类型文件夹）识别出的包与世界。 */
  readonly recognized: {
    readonly behavior: number
    readonly resource: number
    readonly world: boolean
  }
  /** 包内文件数与压缩包大小。 */
  readonly files: number
  readonly bytes: number
  readonly python: ReviewPythonInfo
  readonly findings: readonly ReviewFinding[]
  /** 第一个有错误的阶段：机审每次只返回一个错误码，平台可能在这里停止。 */
  readonly firstFailing: ReviewStage | null
}

/** 运行中的进度；package 为打包与解压。 */
export interface ReviewProgress {
  readonly projectId: string
  readonly stage: 'package' | ReviewStage
  /** 0–1；不确定时为 null。 */
  readonly ratio: number | null
  /** 正在检查的包内文件；没有时为 null。 */
  readonly detail: string | null
}

export interface ReviewState {
  /** 这个项目正在审查时为当前进度。 */
  readonly running: ReviewProgress | null
  /** 上一次完成的结果；没有时为 null。 */
  readonly last: ReviewResult | null
}
