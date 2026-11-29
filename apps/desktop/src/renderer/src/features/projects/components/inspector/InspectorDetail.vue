<script setup lang="ts">
/** 项目详情面板：顶部、本地仓库、开发者平台、关系与测试存档；切换项目时重新读取仓库与存档。 */
import { isOk } from '@workbench/shared'
import { onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Play } from 'lucide-vue-next'
import type { ProjectCard, ProjectDetail } from '../../../../../../shared/dto/projects'
import type { TestSaveView } from '../../../../../../shared/dto/testing'
import { useWorkspace } from '../../composables/use-workspace'
import { projectsApi } from '../../projects-api'
import InspectorHero from './InspectorHero.vue'
import InspectorPlatform from './InspectorPlatform.vue'
import InspectorRelations from './InspectorRelations.vue'
import InspectorRepo from './InspectorRepo.vue'
import InspectorSection from './InspectorSection.vue'
import SaveItem from './SaveItem.vue'

const props = defineProps<{ project: ProjectCard }>()
const emit = defineEmits<{ select: [id: string] }>()
const { t } = useI18n()
const ws = useWorkspace()
const detail = ref<ProjectDetail | null>(null)
const sessions = ref<readonly TestSaveView[]>([])

/** 只采用最后一次请求的结果，快速切换项目时不显示旧数据；静默刷新时保留现有内容避免闪烁。 */
let token = 0
async function load(id: string, silent = false): Promise<void> {
  const mine = ++token
  if (!silent) {
    detail.value = null
    sessions.value = []
  }
  const [d, s] = await Promise.all([projectsApi.peek(id), projectsApi.testingOverview(id)])
  if (mine !== token) return
  detail.value = isOk(d) ? d.value : null
  sessions.value = isOk(s) ? s.value.saves : []
}

watch(
  () => props.project.id,
  (id) => void load(id),
  { immediate: true }
)

const stopTesting = projectsApi.onTestingChanged((e) => {
  if (e.projectId === props.project.id) void load(props.project.id, true)
})
const stopProjects = projectsApi.onChanged((e) => {
  if (e.projectId === null || e.projectId === props.project.id) void load(props.project.id, true)
})
onBeforeUnmount(() => {
  stopTesting()
  stopProjects()
})
</script>

<template>
  <div class="detail">
    <InspectorHero :project="project" />
    <template v-if="project.health === 'ok'">
      <InspectorRepo :detail="detail" />
      <InspectorPlatform :project="project" />
      <InspectorRelations :project="project" @select="emit('select', $event)" />
      <InspectorSection :title="t('nav.saves')">
        <template #icon><Play :size="14" /></template>
        <p v-if="sessions.length === 0" class="muted">{{ t('projects.inspector.noSaves') }}</p>
        <SaveItem
          v-for="s in sessions"
          :key="s.id"
          :session="s"
          :project="project"
          :busy="ws.launching.value === s.id"
          :disabled="ws.launching.value !== null"
          @enter="ws.enter(s)"
        />
      </InspectorSection>
    </template>
    <p v-else class="broken">{{ t(`projects.healthHint.${project.health}`) }}</p>
  </div>
</template>

<style scoped>
.detail {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-content: start;
}

.muted {
  margin: 0;
  color: var(--nw-text-3);
}

.broken {
  margin: 0;
  padding: var(--nw-sp-4);
  color: var(--nw-text-2);
}
</style>
