import type { TestSaveView } from '../../../../shared/dto/testing'

export interface TestSaveGroup {
  readonly id: string
  readonly known: boolean
  readonly name: string
  readonly saves: readonly TestSaveView[]
}

/** 按项目分组测试存档：仍存在的项目各自一组，所有已移除项目的存档合并为一个板块排在最后。 */
export function groupTestSaves(
  saves: readonly TestSaveView[],
  projectNames: ReadonlyMap<string, string>,
  removedLabel: string
): TestSaveGroup[] {
  const byProject = new Map<string, TestSaveView[]>()
  const removed: TestSaveView[] = []
  for (const save of saves) {
    if (projectNames.has(save.projectId)) {
      const list = byProject.get(save.projectId)
      if (list) list.push(save)
      else byProject.set(save.projectId, [save])
    } else {
      removed.push(save)
    }
  }
  const groups: TestSaveGroup[] = [...byProject].map(([id, list]) => ({
    id,
    known: true,
    name: projectNames.get(id) ?? removedLabel,
    saves: list
  }))
  if (removed.length > 0) {
    groups.push({ id: '__removed__', known: false, name: removedLabel, saves: removed })
  }
  return groups
}
