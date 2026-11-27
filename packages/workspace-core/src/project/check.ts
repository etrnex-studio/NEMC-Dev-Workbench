import { join } from 'node:path'
import { isOk } from '@workbench/shared'
import { WORKBENCH_PATH } from '../config/project-dir'
import { parseWorkbench } from '../config/workbench'
import type { FileSystemPort } from '../ports'

/** 已登记项目的目录状态，处理方式见 docs/architecture/project-management.md §5.2。 */
export type ProjectHealth = 'ok' | 'missing_dir' | 'missing_marker' | 'mismatch'

export interface ProjectCheckTarget {
  readonly dir: string
  readonly expectedId: string
}

export async function checkProject(
  target: ProjectCheckTarget,
  fs: FileSystemPort
): Promise<ProjectHealth> {
  if ((await fs.list(target.dir)) === null) return 'missing_dir'
  const text = await fs.readText(join(target.dir, WORKBENCH_PATH))
  const parsed = text === null ? null : parseWorkbench(text)
  if (!parsed || !isOk(parsed)) return 'missing_marker'
  return parsed.value.id.toUpperCase() === target.expectedId.toUpperCase() ? 'ok' : 'mismatch'
}
