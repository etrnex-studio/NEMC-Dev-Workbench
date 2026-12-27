<script setup lang="ts">
/** 存储：本项目的测试存档与运行日志的位置与占用（不在项目目录里），可以单独指定位置、清理日志或删除全部存档。 */
import { isOk } from '@workbench/shared'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NDropdown } from 'naive-ui'
import { Ellipsis, FolderOpen } from 'lucide-vue-next'
import type { ProjectCleanTarget, ProjectStorageView } from '../../../../../../shared/dto/storage'
import AsyncReveal from '../../../../components/base/AsyncReveal.vue'
import { formatBytes } from '../../../../components/base/format-bytes'
import InfoRow from '../../../../components/base/InfoRow.vue'
import InfoRows from '../../../../components/base/InfoRows.vue'
import { useRequest } from '../../../../composables/use-request'
import { useConfirm } from '../../../../composables/use-confirm'
import { projectsApi } from '../../projects-api'

const props = defineProps<{ projectId: string }>()
const { t } = useI18n()
const { run } = useRequest()
const confirm = useConfirm()
const view = ref<ProjectStorageView | null>(null)
const busy = ref(false)

async function act(
  call: () => ReturnType<typeof projectsApi.storage>,
  done?: string
): Promise<void> {
  busy.value = true
  try {
    const next = await run(call, done)
    if (next) view.value = next
  } finally {
    busy.value = false
  }
}

async function clean(target: ProjectCleanTarget): Promise<void> {
  const ok = await confirm({
    title: t(`projects.storage.clean.${target}`),
    content: t(`projects.storage.confirm.${target}`),
    positiveText: t(`projects.storage.clean.${target}`)
  })
  if (ok)
    await act(
      () => projectsApi.storageClean(props.projectId, target),
      t('projects.storage.cleaned')
    )
}

const menu = computed(() => [
  { key: 'choose', label: t('projects.storage.choose') },
  { key: 'reset', label: t('projects.storage.reset') },
  { type: 'divider', key: 'd' },
  { key: 'logs', label: t('projects.storage.clean.logs') },
  { key: 'saves', label: t('projects.storage.clean.saves') }
])

function onMenu(key: string | number): void {
  if (key === 'choose') void act(() => projectsApi.storageChoose(props.projectId))
  else if (key === 'reset') void act(() => projectsApi.storageReset(props.projectId))
  else void clean(key as ProjectCleanTarget)
}

async function refresh(): Promise<void> {
  const res = await projectsApi.storage(props.projectId)
  if (isOk(res)) view.value = res.value
}

onMounted(() => act(() => projectsApi.storage(props.projectId)))
onBeforeUnmount(
  projectsApi.onTestingChanged((e) => {
    if (e.projectId === props.projectId) void refresh()
  })
)
</script>

<template>
  <NCard size="small" :title="t('projects.storage.title')">
    <template #header-extra>
      <div class="extra">
        <NButton size="small" quaternary @click="run(() => projectsApi.storageOpen(projectId))">
          <template #icon><FolderOpen :size="14" /></template>
          {{ t('projects.storage.open') }}
        </NButton>
        <NDropdown trigger="click" :options="menu" :disabled="busy || view?.busy" @select="onMenu">
          <NButton size="small" quaternary :aria-label="t('projects.actions.more')" :loading="busy">
            <template #icon><Ellipsis :size="14" /></template>
          </NButton>
        </NDropdown>
      </div>
    </template>
    <AsyncReveal :ready="view !== null" :placeholder-height="40">
      <div v-if="view" class="rows">
        <InfoRows>
          <InfoRow :label="t('projects.storage.location')">
            <span class="row__value mono" :title="view.dir">{{ view.dir }}</span>
            <span class="row__source">
              {{ t(view.custom ? 'projects.storage.custom' : 'projects.storage.default') }}
            </span>
          </InfoRow>
          <InfoRow :label="t('projects.storage.usage')">
            <span class="row__value">
              {{ t('projects.storage.saves', { size: formatBytes(view.usage.saves) }) }} ·
              {{ t('projects.storage.logs', { size: formatBytes(view.usage.logs) }) }}
            </span>
          </InfoRow>
        </InfoRows>
        <p v-if="view.busy" class="hint">{{ t('projects.storage.busy') }}</p>
      </div>
    </AsyncReveal>
  </NCard>
</template>

<style scoped>
.extra {
  display: flex;
  gap: var(--nw-sp-1);
}

.rows {
  display: grid;
  gap: var(--nw-sp-2);
}

.row__source,
.hint {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}

.row__source {
  flex: none;
  margin-left: auto;
}

.row__value {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hint {
  margin: 0;
}

.mono {
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-sm);
}
</style>
