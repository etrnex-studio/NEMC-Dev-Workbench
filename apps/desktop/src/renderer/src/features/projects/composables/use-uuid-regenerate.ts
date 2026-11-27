import { ref, shallowRef, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ProjectDetail, UuidPlanView } from '../../../../../shared/dto/projects'
import { useRequest } from '../../../composables/use-request'
import { projectsApi } from '../projects-api'
import { useDetailSave } from './use-project-info'

/**
 * 重新生成包的 UUID：先读预览（要改写的文件、其他项目的依赖、推送设置的重置），确认后执行；
 * 其他项目的依赖只在确认框里另外勾选时一起改写。
 */
export function useUuidRegenerate(
  project: Ref<ProjectDetail>,
  changed: (detail: ProjectDetail) => void
) {
  const { t } = useI18n()
  const { run } = useRequest()
  const { saving, save } = useDetailSave(changed)
  const plan = shallowRef<UuidPlanView | null>(null)
  /** 正在读取预览的包路径。 */
  const planning = ref<string | null>(null)

  async function open(path: string): Promise<void> {
    planning.value = path
    try {
      plan.value = (await run(() => projectsApi.uuidPlan(project.value.id, path))) ?? null
    } finally {
      planning.value = null
    }
  }

  async function apply(withOthers: boolean): Promise<void> {
    const current = plan.value
    if (!current) return
    const others = withOthers ? current.others.map((p) => p.id) : []
    const done = await save(
      () => projectsApi.regenerateUuids(project.value.id, current.path, others),
      t('projects.info.packs.uuid.done')
    )
    if (done) plan.value = null
  }

  return {
    plan,
    planning,
    saving,
    open,
    apply,
    close: () => void (plan.value = null)
  }
}
