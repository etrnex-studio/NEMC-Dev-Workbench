/** MC Studio 作品的分组与导入进度到行状态的换算（纯函数）。 */
import type {
  ImportProgress,
  McStudioWorkView,
  ProjectType
} from '../../../../../shared/dto/projects'

type WorkGroupKey = ProjectType | 'unsupported'
export type RowState = 'waiting' | ImportProgress['state']

export interface WorkGroup {
  readonly key: WorkGroupKey
  readonly works: readonly McStudioWorkView[]
}

export interface RowStatus {
  readonly state: RowState
  /** 0–100；没有总数时为 null。 */
  readonly percent: number | null
  readonly message: string
}

const GROUP_ORDER: readonly WorkGroupKey[] = ['addon', 'map', 'lobby', 'texture', 'unsupported']

export const canImport = (work: McStudioWorkView): boolean =>
  work.unsupported === null && work.type !== null

const groupOf = (work: McStudioWorkView): WorkGroupKey =>
  canImport(work) && work.type ? work.type : 'unsupported'

export function groupWorks(works: readonly McStudioWorkView[]): WorkGroup[] {
  return GROUP_ORDER.map((key) => ({ key, works: works.filter((w) => groupOf(w) === key) })).filter(
    (group) => group.works.length > 0
  )
}

/** describe 把失败转成界面文本（按失败码本地化）。 */
export function statusOf(
  progress: ImportProgress | undefined,
  waiting: boolean,
  describe: (failure: ImportProgress) => string = (p) => p.message
): RowStatus | null {
  if (!progress) return waiting ? { state: 'waiting', percent: null, message: '' } : null
  const percent =
    progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : null
  const message = progress.state === 'failed' ? describe(progress) : progress.message
  return { state: progress.state, percent, message }
}
