/** 日志窗口：运行中与已结束的测试实例的日志，以及按存档保存的历史日志。 */
import type { TestInstanceState } from './testing'

export interface LogLine {
  /** 实例内递增的序号。 */
  readonly seq: number
  readonly text: string
  /** 工作台收到这一行的时间（毫秒）。 */
  readonly at: number
}

/** 日志窗口里的一个条目：运行中的实例、已结束但未移除的实例，或打开的历史日志。 */
export interface LogSourceView {
  readonly id: string
  readonly projectId: string
  readonly projectName: string
  readonly saveId: string
  readonly saveName: string
  /** live 为实例；history 为历史日志文件。 */
  readonly kind: 'live' | 'history'
  /** 历史日志没有运行状态。 */
  readonly state: TestInstanceState | null
  readonly startedAt: number
  readonly endedAt: number | null
  /** 重载资源后正在重新进入存档。 */
  readonly reentering: boolean
  readonly lineCount: number
  readonly errorCount: number
}

export interface LogChunk {
  readonly sourceId: string
  readonly lines: readonly LogLine[]
  /** 下次读取的起点。 */
  readonly next: number
  /** 起点之前已被挤出内存缓冲的行数；完整内容在日志文件里。 */
  readonly dropped: number
}

/** 存档目录里保存的一次运行的日志。 */
export interface LogHistoryEntry {
  readonly file: string
  readonly saveId: string
  readonly saveName: string
  readonly startedAt: number
  readonly size: number
}

/** 动态调试：在客户端或服务端执行代码（MCDK 的 execute_code，Python 2）。 */
export type CodeSide = 'client' | 'server'

export interface CodeRunResult {
  readonly ok: boolean
  /** 返回值或错误说明。 */
  readonly output: string
  readonly durationMs: number
}

/** MCDK 工具返回的图片块。 */
export interface McdkToolImage {
  readonly data: string
  readonly mimeType: string
}

/** 离箱调用运行中实例 MCDK 工具的结果。 */
export interface McdkToolCallResult {
  readonly ok: boolean
  readonly output: string
  readonly text: string
  readonly structured: unknown
  readonly images: readonly McdkToolImage[]
  readonly durationMs: number
}

/** 等待日志命中某条规则的结果。 */
export interface LogWaitResult {
  readonly matched: boolean
  readonly timedOut: boolean
  readonly ended: boolean
  readonly line: LogLine | null
  readonly next: number
}

/** 调试面板的宽度：打开时日志窗口向右加宽这么多，日志区域不变。 */
export const DEBUG_PANEL_WIDTH = 400
/** 日志窗口左侧来源栏的展开与收起宽度：收起时窗口最小宽度与当前宽度同步减小二者的差值。 */
export const LOG_SIDER_WIDTH = 260
export const LOG_SIDER_COLLAPSED_WIDTH = 56

/** JSON UI 调试器：游戏当前打开的界面，top 为最上层的一个（找不到时为 null）。 */
export interface JsonUiScreens {
  readonly screens: readonly string[]
  readonly top: string | null
}

/** JSON UI 的一个控件：path 用来继续展开或查看详情。 */
export interface JsonUiNode {
  readonly path: string
  readonly name: string
  /** 控件类型（panel、label、image…）；调试器没有给出时为 null。 */
  readonly type: string | null
  readonly visible: boolean | null
  /** 子控件数；不能列出子控件时为 null。 */
  readonly childCount: number | null
}

/** 一个控件的子控件；enumerable 为 false 时这个控件不能列出子控件。 */
export interface JsonUiChildren {
  readonly nodes: readonly JsonUiNode[]
  readonly truncated: boolean
  readonly enumerable: boolean
}

/** Native 性能分析在这台机器上能不能做；不能时给出原因。 */
export interface PerfAvailability {
  readonly available: boolean
  readonly reason: string | null
}

/** 性能分析任务进行中的状态；其余为结束状态（completed、failed、aborted 等）。 */
export const PERF_ACTIVE_STATES = [
  'created',
  'starting',
  'running',
  'finalizing',
  'persisting'
] as const

/** 一次性能分析采集；state 为 MCDK 的任务状态。 */
export interface PerfJob {
  readonly id: string
  readonly state: string
  /** MCDK 对当前状态的说明（失败时为原因）。 */
  readonly message: string
  readonly partial: boolean
}

/** 性能分析的一个函数区段（Native 为引擎的 zone）；时间单位为纳秒。 */
export interface PerfZone {
  readonly id: number
  readonly name: string
  readonly file: string
  readonly line: number
  readonly thread: string
  readonly calls: number
  readonly total: number
  readonly self: number
  readonly mean: number
  readonly max: number
  /** 最慢的几次调用：开始时间与耗时。 */
  readonly slowest: readonly { readonly start: number; readonly duration: number }[]
}

/** 调用树的节点；时间单位为纳秒。 */
export interface PerfNode {
  readonly id: number
  readonly name: string
  readonly file: string
  readonly line: number
  readonly calls: number
  readonly total: number
  readonly self: number
  readonly children: readonly PerfNode[]
}

export interface PerfThread {
  readonly id: string
  readonly name: string
  readonly calls: number
  readonly total: number
  readonly roots: readonly PerfNode[]
}

/** 一次采集的完整结果（MCDK 保存的 data.json）。 */
export interface PerfDataset {
  readonly zones: readonly PerfZone[]
  readonly threads: readonly PerfThread[]
  /** 有 capture.tracy，可以用 Tracy Profiler 打开。 */
  readonly hasTrace: boolean
}

/** 保存在项目里的一次采集。 */
export interface PerfResultView {
  readonly jobId: string
  readonly kind: string
  readonly completedAt: string
  readonly partial: boolean
  readonly hasTrace: boolean
}
