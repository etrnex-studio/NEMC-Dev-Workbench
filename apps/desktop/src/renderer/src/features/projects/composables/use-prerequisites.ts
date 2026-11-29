import { computed, onBeforeUnmount, ref, shallowRef, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ProjectCard, ProjectDetail } from '../../../../../shared/dto/projects'
import { useRequest } from '../../../composables/use-request'
import { projectsApi } from '../projects-api'
import { useConfirm } from '../../../composables/use-confirm'

/** 前置管理：可选的本机项目（第一次打开选择框时读取）、添加与移除；成功后交回最新的详情。 */
export function usePrerequisites(
  project: Ref<ProjectDetail>,
  changed: (detail: ProjectDetail) => void
) {
  const { t } = useI18n()
  const { run } = useRequest()
  const confirm = useConfirm()
  const all = shallowRef<readonly ProjectCard[] | null>(null)
  const busy = ref(false)

  async function fetchCandidates(force: boolean): Promise<void> {
    if (all.value && !force) return
    const overview = await run(projectsApi.overview)
    all.value = overview?.projects ?? []
  }

  const loadCandidates = (): Promise<void> => fetchCandidates(false)

  onBeforeUnmount(
    projectsApi.onChanged(() => {
      if (all.value !== null) void fetchCandidates(true)
    })
  )

  const byId = computed(() => new Map((all.value ?? []).map((p) => [p.id, p])))
  const candidates = computed(() => {
    const taken = new Set(project.value.prerequisites.map((p) => p.project))
    return (all.value ?? []).filter(
      (p) => p.id !== project.value.id && p.health === 'ok' && !taken.has(p.id)
    )
  })

  async function apply(
    call: () => ReturnType<typeof projectsApi.addPrerequisite>,
    success: string
  ) {
    busy.value = true
    try {
      const next = await run(call, success)
      if (next) changed(next)
    } finally {
      busy.value = false
    }
  }

  const add = (target: string) =>
    apply(() => projectsApi.addPrerequisite(project.value.id, target), t('projects.prereq.added'))

  async function remove(target: string, name: string): Promise<void> {
    const ok = await confirm({
      title: t('projects.prereq.remove'),
      content: t('projects.prereq.removeConfirm', { name }),
      positiveText: t('projects.prereq.remove')
    })
    if (!ok) return
    await apply(
      () => projectsApi.removePrerequisite(project.value.id, target),
      t('projects.prereq.removed')
    )
  }

  return { candidates, byId, busy, loadCandidates, add, remove }
}
