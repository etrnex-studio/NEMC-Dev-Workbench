import { computed, reactive, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type {
  ProjectDetail,
  WorldPackView,
  WorldSettingsInput
} from '../../../../../shared/dto/projects'
import { useConfirm } from '../../../composables/use-confirm'
import {
  editFormOf,
  worldChange,
  worldFormValid,
  type WorldEditForm
} from '../components/detail/world/world-form'
import { projectsApi } from '../projects-api'
import { useDetailSave } from './use-project-info'

/**
 * 世界卡片：信息页的世界表单（详情更新后重置）与保存、世界图标、包列表条目、同步包列表与创建世界；
 * 成功后交回最新的详情。
 */
export function useProjectWorld(
  project: Ref<ProjectDetail>,
  changed: (detail: ProjectDetail) => void
) {
  const { t } = useI18n()
  const confirm = useConfirm()
  const { saving, save } = useDetailSave(changed)
  const id = (): string => project.value.id
  const world = computed(() => project.value.world)

  const form = reactive<WorldEditForm>(editFormOf(null))
  const reset = (): void => void Object.assign(form, editFormOf(world.value))
  watch(world, reset, { immediate: true })
  const change = computed(() => (world.value ? worldChange(world.value, form) : null))
  const valid = computed(() => world.value !== null && worldFormValid(world.value, form))

  async function submit(): Promise<void> {
    const next = change.value
    if (next) await save(() => projectsApi.updateWorld(id(), next), t('projects.info.saved'))
  }

  /** 从包列表删掉不属于项目的一条；先确认。 */
  async function removeEntry(entry: WorldPackView): Promise<void> {
    const yes = await confirm({
      title: t('projects.info.world.removeEntryTitle'),
      content: t('projects.info.world.removeEntryConfirm', { uuid: entry.uuid }),
      positiveText: t('projects.info.world.removeEntry')
    })
    if (!yes) return
    await save(
      () => projectsApi.removeListEntry(id(), entry.kind, entry.uuid),
      t('projects.info.world.entryRemoved')
    )
  }

  return {
    form,
    change,
    valid,
    saving,
    reset,
    submit,
    removeEntry,
    setIcon: (source: 'file' | 'cover') =>
      save(() => projectsApi.setWorldIcon(id(), source), t('projects.info.world.iconSaved')),
    syncLists: () =>
      save(() => projectsApi.syncPackLists(id()), t('projects.info.packs.listsSynced')),
    create: (settings: WorldSettingsInput) =>
      save(() => projectsApi.createWorld(id(), settings), t('projects.info.world.created'))
  }
}
