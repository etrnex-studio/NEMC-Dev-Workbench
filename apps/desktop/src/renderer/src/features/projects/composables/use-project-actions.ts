import { ref } from 'vue'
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

/** 卡片与详情共用的项目操作；重新定位与写入标记成功后调用 changed 刷新数据。 */
export function useProjectActions(changed: () => unknown) {
  const { run } = useRequest()
  const { t } = useI18n()
  const confirm = useConfirm()
  const message = useMessage()
  const busyId = ref<string | null>(null)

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

  /** 资源库内的项目移到回收站；confirmName 必须与项目名一致，stopRunning 为 true 时先停止运行中的测试。 */
  const deleteProject = (
    project: ProjectRef,
    confirmName: string,
    stopRunning = false
  ): Promise<boolean> =>
    perform(
      project.id,
      () => projectsApi.deleteProject(project.id, confirmName, stopRunning),
      t('projects.toast.deleted')
    )

  return {
    busyId,
    remove,
    deleteProject,
    relocate: (id: string) =>
      fix(id, () => projectsApi.relocate(id), t('projects.toast.relocated')),
    repair: (id: string) => fix(id, () => projectsApi.repair(id), t('projects.toast.repaired')),
    /** 经系统对话框选择位置后打包导出；取消时不提示。 */
    exportProject: async (id: string, format: ExportFormat) => {
      busyId.value = id
      try {
        const done = await run(() => projectsApi.exportProject(id, format))
        if (done) message.success(t('projects.toast.exported', { path: done.path }))
      } finally {
        busyId.value = null
      }
    },
    openFolder: (id: string) => void run(() => projectsApi.openFolder(id)),
    openEditor: (id: string) => void run(() => projectsApi.openEditor(id))
  }
}
