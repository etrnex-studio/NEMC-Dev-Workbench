/** 项目标记 .mcwb/workbench.json 的写入：先写临时文件再改名，崩溃时不会留下写了一半的标记。 */
import { join } from 'node:path'
import { serializeWorkbench, WORKBENCH_PATH, type WorkbenchFile } from '@workbench/workspace-core'
import { writeAtomically } from '../../infra/json-store'

export const markerPath = (dir: string): string => join(dir, ...WORKBENCH_PATH.split('/'))

export async function writeMarker(dir: string, file: WorkbenchFile): Promise<void> {
  await writeAtomically(markerPath(dir), serializeWorkbench(file))
}
