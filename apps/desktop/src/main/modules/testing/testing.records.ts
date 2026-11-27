/** 存档记录的读改写：经存储的 update 排队进行，启动、结束与删除同时发生时不会互相覆盖。 */
import { sameSaveName } from '../../../shared/test-save'
import type { JsonStore } from '../../infra/json-store'
import type { SavesFile, TestSave } from './testing.schema'

export const updateSaves = (
  store: JsonStore<SavesFile>,
  change: (saves: readonly TestSave[]) => TestSave[]
): Promise<void> => store.update((file) => ({ ...file, saves: change(file.saves) }))

/** 新增或替换一条记录。 */
export const putSave = (store: JsonStore<SavesFile>, save: TestSave): Promise<void> =>
  updateSaves(store, (saves) => [...saves.filter((s) => s.id !== save.id), save])

/** 同一项目里已有同名的其他存档（名称忽略首尾空白与大小写）。 */
export function nameTaken(
  saves: readonly TestSave[],
  input: { projectId: string; name: string; saveId: string | null }
): boolean {
  return saves.some(
    (s) =>
      s.projectId === input.projectId && s.id !== input.saveId && sameSaveName(s.name, input.name)
  )
}
