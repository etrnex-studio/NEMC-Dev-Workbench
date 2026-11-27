/** review 模块的 IPC 契约：模拟审查的运行、取消、上次结果与在编辑器中打开结果所在的文件。 */
import type { ReviewProgress, ReviewResult, ReviewState } from '../../dto/review'

export interface ReviewContract {
  /** 当前进度与上次结果。 */
  'review:state': { request: { projectId: string }; response: ReviewState }
  /**
   * 按推送的打包方式打出包并逐阶段检查，完成后返回结果并保存为上次结果；进度经 review:progress 推送。
   * 同一时间只运行一个（review_busy）；取消时失败码为 review_cancelled。
   */
  'review:start': { request: { projectId: string }; response: ReviewResult }
  'review:cancel': { request: { projectId: string }; response: null }
  /** 用 VS Code 打开项目内的文件到这一行（projectFile 为结果中的项目相对路径）。 */
  'review:open-file': {
    request: { projectId: string; projectFile: string; line: number | null }
    response: null
  }
}

export interface ReviewEvents {
  'review:progress': ReviewProgress
}

export const REVIEW_CHANNELS = [
  'review:state',
  'review:start',
  'review:cancel',
  'review:open-file'
] as const satisfies readonly (keyof ReviewContract)[]

export const REVIEW_EVENT_CHANNELS = [
  'review:progress'
] as const satisfies readonly (keyof ReviewEvents)[]
