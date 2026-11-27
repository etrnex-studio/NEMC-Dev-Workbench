import { ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { PackKind, Result } from '@workbench/shared'
import type {
  ProjectDetail,
  ProjectInfoChange,
  ProjectPacksChange
} from '../../../../../shared/dto/projects'
import { useConfirm } from '../../../composables/use-confirm'
import { useRequest } from '../../../composables/use-request'
import { projectsApi } from '../projects-api'

/** 一次修改：成功后提示并交回最新的详情，返回是否成功；saving 表示进行中。 */
export function useDetailSave(changed: (detail: ProjectDetail) => void) {
  const { run } = useRequest()
  const saving = ref(false)

  async function save(call: () => Promise<Result<ProjectDetail>>, done: string): Promise<boolean> {
    saving.value = true
    try {
      const next = await run(call, done)
      if (next) changed(next)
      return next !== undefined
    } finally {
      saving.value = false
    }
  }

  return { saving, save }
}

/** 信息页签的保存：基本信息、包与版本（含添加、移除包与同步包列表）、Git 远程；成功后交回最新的详情。 */
export function useProjectInfo(
  project: Ref<ProjectDetail>,
  changed: (detail: ProjectDetail) => void
) {
  const { t } = useI18n()
  const confirm = useConfirm()
  const { saving, save } = useDetailSave(changed)
  const id = (): string => project.value.id

  /** 包文件夹移到回收站，并从项目与包列表中移除；先确认。 */
  async function removePack(path: string): Promise<boolean> {
    const yes = await confirm({
      title: t('projects.info.packs.removeTitle'),
      content: t('projects.info.packs.removeConfirm', { path }),
      positiveText: t('projects.info.packs.remove')
    })
    if (!yes) return false
    return save(() => projectsApi.removePack(id(), path), t('projects.info.packs.removed'))
  }

  return {
    saving,
    saveInfo: (change: ProjectInfoChange) =>
      save(() => projectsApi.updateInfo(id(), change), t('projects.info.saved')),
    savePacks: (change: ProjectPacksChange) =>
      save(() => projectsApi.updatePacks(id(), change), t('projects.info.saved')),
    rescanPacks: () =>
      save(() => projectsApi.rescanPacks(id()), t('projects.info.packs.rescanned')),
    addPack: (input: { kind: PackKind; name: string; folder: string }) =>
      save(() => projectsApi.addPack(id(), input), t('projects.info.packs.added')),
    removePack,
    syncPackLists: () =>
      save(() => projectsApi.syncPackLists(id()), t('projects.info.packs.listsSynced')),
    setRemote: (url: string | null) =>
      save(
        () => projectsApi.setRemote(id(), url),
        t(url ? 'projects.info.remote.saved' : 'projects.info.remote.removed')
      )
  }
}

/** x.y.z 的版本号（每段最多 6 位数字）。 */
export const VERSION = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/
