/**
 * 模拟审查的共用定义：阶段、等级、结果条目与引用的官方页面；主进程、渲染进程与 workspace-core 共用。
 * 规则与流程见 docs/architecture/review.md。
 */

/**
 * 阶段，对应官方《打包错误信息汇整》的错误发生的位置：
 * archive 压缩包与文件名、packs 包类型识别、structure 目录结构、manifest、json、content 资源内容、python 脚本。
 */
export type ReviewStage =
  'archive' | 'packs' | 'structure' | 'manifest' | 'json' | 'content' | 'python'

export const REVIEW_STAGES: readonly ReviewStage[] = [
  'archive',
  'packs',
  'structure',
  'manifest',
  'json',
  'content',
  'python'
]

/** error 机审实测会报；warning 文档或平台明确不让用，机审是否拦截未实测。 */
export type ReviewSeverity = 'error' | 'warning'

/** 一条结果；R 为规则 ID（workspace-core 里收窄为规则表的键）。 */
export interface ReviewFinding<R extends string = string> {
  /** 规则 ID，界面按它取文案（review.rules.<rule>）。 */
  readonly rule: R
  readonly stage: ReviewStage
  readonly severity: ReviewSeverity
  /** 官方《打包错误信息汇整》的错误码；没有对应的为 null。 */
  readonly code: number | null
  /** 包内路径（/ 分隔）；针对整个包的为 null。 */
  readonly file: string | null
  /** 对应的项目内相对路径（/ 分隔），可以在编辑器中打开；无法对应时为 null。 */
  readonly projectFile: string | null
  /** 从 1 开始；没有行号时为 null。 */
  readonly line: number | null
  /** 从 0 开始（与 pylint 相同）；没有列号时为 null。 */
  readonly column: number | null
  /** 文案参数；pylint 的结果为 messageId、symbol 与原文 message。 */
  readonly params: Readonly<Record<string, string | number>>
  /** 命中差异表（机审环境与运行时、白名单不一致的已知一处）时为条目 ID，界面显示说明与建议写法。 */
  readonly gap: string | null
}

/** 规则与结果引用的官方页面。 */
export const REVIEW_DOCS = {
  errors:
    'https://mc.163.com/dev/mcmanual/mc-dev/mcguide/50-常见问题答疑/60-我的世界中国版打包错误信息汇整.html',
  upload:
    'https://mc.163.com/dev/mcmanual/mc-dev/mcguide/35-上架与入驻/课程11-我的世界中国版资源上传规则.html',
  whitelist:
    'https://mc.163.com/dev/mcmanual/mc-dev/mcguide/36-审核与下架/课程07-Python模块白名单.html'
} as const
