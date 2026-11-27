import { reactive, ref } from 'vue'
import { isOk } from '@workbench/shared'
import type { ArchivePlanView, ProjectType } from '../../../../../../shared/dto/projects'
import { useRequest } from '../../../../composables/use-request'
import type { PickerItem } from '../../composables/use-component-picker'
import { typeForCategory } from '../../labels'
import { projectsApi } from '../../projects-api'

export interface ArchiveModel {
  plan: ArchivePlanView | null
  name: string
  initGit: boolean
  /** 导入为哪种类型：按识别结果（平台组件按资源类别）预选，可以在同一类内改选。 */
  type: ProjectType | null
  /** 从平台组件创建时选中的组件；导入后自动关联。 */
  component: PickerItem | null
  /** 平台下载失败的原因；显示在表单中，并提供改用本地压缩包。 */
  error: string
}

const blank = (): ArchiveModel => ({
  plan: null,
  name: '',
  initGit: false,
  type: null,
  component: null,
  error: ''
})

/** 压缩包导入与从平台组件创建共用：取得导入计划（本地选择或平台下载），失败时保留原因。 */
export function useArchivePlan(gitAvailable: () => boolean) {
  const { run, failureText } = useRequest()
  const model = reactive<ArchiveModel>(blank())
  const planning = ref(false)

  function accept(plan: ArchivePlanView): void {
    const type = typeForCategory(model.component?.category ?? null, plan.type)
    Object.assign(model, { plan, name: plan.name, initGit: gitAvailable(), type, error: '' })
  }

  async function chooseLocal(): Promise<void> {
    planning.value = true
    try {
      const componentId = model.component?.id ?? null
      const plan = await run(() => projectsApi.planArchive(componentId))
      if (plan) accept(plan)
    } finally {
      planning.value = false
    }
  }

  async function fetchPlatform(component: PickerItem): Promise<void> {
    Object.assign(model, { component, plan: null, error: '' })
    planning.value = true
    try {
      const result = await projectsApi.platformFetch(component.id)
      if (isOk(result)) accept(result.value)
      else model.error = failureText(result) ?? ''
    } finally {
      planning.value = false
    }
  }

  const reset = (): void => void Object.assign(model, blank())
  return { model, planning, chooseLocal, fetchPlatform, reset }
}
