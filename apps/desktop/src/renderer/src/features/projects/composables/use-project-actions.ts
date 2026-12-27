import { ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'
import type { Result } from '@workbench/shared'
import type { ExportFormat } from '../../../../../shared/dto/projects'
import { useRequest } from '../../../composables/use-request'
import { projectsApi } from '../projects-api'
import { useConfirm } from '../../../composables/use-confirm'

interface ProjectRef {
  readonly id: string
  readonly name: string
}

function createActionRunner(
  busyId: Ref<string | null>,
  run: ReturnType<typeof useRequest>['run'],
  changed: () => unknown
) {
  async function perform<T>(
    id: string,
    call: () => Promise<Result<T>>,
    success: string
  ): Promise<boolean> {
    busyId.value = id
    try {
      return (await run(call, success)) !== undefined
    } finally {
      busyId.value = null
    }
  }
  async function fix<T>(id: string, call: () => Promise<Result<T>>, success: string) {
    if (await perform(id, call, success)) await changed()
  }
  return { perform, fix }
}

/** 卡片与详情共用的项目操作；重新定位与写入标记成功后调用 changed 刷新数据。 */
export function useProjectActions(changed: () => unknown) {
  const { run } = useRequest()
  const { t } = useI18n()
  const confirm = useConfirm()
  const message = useMessage()
  const busyId = ref<string | null>(null)
  const { perform, fix } = createActionRunner(busyId, run, changed)

  /** 只删除登记，不动文件；返回是否已移除。 */
  async function remove(project: ProjectRef): Promise<boolean> {
    const ok = await confirm({
      title: t('projects.remove.title'),
      content: t('projects.remove.content', { name: project.name }),
      positiveText: t('projects.actions.remove')
    })
    if (!ok) return false
    return perform(project.id, () => projectsApi.remove(project.id), t('projects.toast.removed'))
  }

  /** 经系统对话框选择位置后打包导出；取消时不提示。 */
  async function exportProject(id: string, format: ExportFormat) {
    busyId.value = id
    try {
      const done = await run(() => projectsApi.exportProject(id, format))
      if (done) message.success(t('projects.toast.exported', { path: done.path }))
    } finally {
      busyId.value = null
    }
  }

  /** 打开内置编辑器前提示实验性状态，避免误入未完善功能。 */
  async function openStudioEditor(id: string): Promise<void> {
    const ok = await confirm({
      title: t('projects.studioEditorConfirm.title'),
      content: t('projects.studioEditorConfirm.content'),
      positiveText: t('projects.studioEditorConfirm.confirm'),
      tone: 'warning'
    })
    if (!ok) return
    void run(() => projectsApi.openStudioEditor(id))
  }

  return {
    busyId,
    remove,
    deleteProject: (project: ProjectRef, confirmName: string, stopRunning = false) =>
      perform(
        project.id,
        () => projectsApi.deleteProject(project.id, confirmName, stopRunning),
        t('projects.toast.deleted')
      ),
    relocate: (id: string) =>
      fix(id, () => projectsApi.relocate(id), t('projects.toast.relocated')),
    repair: (id: string) => fix(id, () => projectsApi.repair(id), t('projects.toast.repaired')),
    exportProject,
    openFolder: (id: string) => void run(() => projectsApi.openFolder(id)),
    openEditor: (id: string) => void run(() => projectsApi.openEditor(id)),
    openStudioEditor
  }
}
