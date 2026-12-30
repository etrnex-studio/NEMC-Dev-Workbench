<script setup lang="ts">
/** 项目页右侧面板（检查器）：标签“项目详情 / 测试存档”与收起按钮；没有选中项目时显示测试存档。 */
import { isOk } from '@workbench/shared'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NTab, NTabs, NTooltip } from 'naive-ui'
import { PanelRight } from 'lucide-vue-next'
import type { ProjectCard } from '../../../../../../shared/dto/projects'
import type { TestSaveView } from '../../../../../../shared/dto/testing'
import { useWorkspace } from '../../composables/use-workspace'
import { projectsApi } from '../../projects-api'
import InspectorDetail from './InspectorDetail.vue'
import SaveItem from './SaveItem.vue'

export type InspectorTab = 'detail' | 'saves'

const props = defineProps<{ project: ProjectCard | null }>()
const tab = defineModel<InspectorTab>('tab', { required: true })
const emit = defineEmits<{ collapse: []; select: [id: string] }>()
const { t } = useI18n()
const ws = useWorkspace()
const sessions = ref<readonly TestSaveView[]>([])

const shown = computed<InspectorTab>(() => (props.project ? tab.value : 'saves'))

async function loadSessions(): Promise<void> {
  const result = await projectsApi.testingOverview(null)
  sessions.value = isOk(result) ? result.value.saves : []
}

watch(shown, (value) => value === 'saves' && void loadSessions())
onMounted(() => shown.value === 'saves' && void loadSessions())
onBeforeUnmount(
  projectsApi.onTestingChanged(() => {
    if (shown.value === 'saves') void loadSessions()
  })
)
</script>

<template>
  <div class="inspector">
    <div class="inspector__head">
      <NTabs
        :value="shown"
        type="line"
        size="small"
        class="inspector__tabs"
        @update:value="(v: InspectorTab) => (tab = v)"
      >
        <NTab name="detail" :disabled="!project">{{ t('projects.inspector.detail') }}</NTab>
        <NTab name="saves">{{ t('nav.saves') }}</NTab>
      </NTabs>
      <NTooltip>
        <template #trigger>
          <NButton
            quaternary
            size="small"
            :aria-label="t('projects.inspector.collapse')"
            @click="emit('collapse')"
          >
            <template #icon><PanelRight :size="15" /></template>
          </NButton>
        </template>
        {{ t('projects.inspector.collapse') }}
      </NTooltip>
    </div>
    <div class="inspector__body">
      <InspectorDetail
        v-if="shown === 'detail' && project"
        :key="project.id"
        :project="project"
        @select="emit('select', $event)"
      />
      <div v-else class="saves">
        <p v-if="sessions.length === 0" class="muted">{{ t('projects.inspector.noSaves') }}</p>
        <SaveItem
          v-for="s in sessions"
          :key="s.id"
          :session="s"
          :project="ws.byId(s.projectId) ?? null"
          :busy="ws.launching.value === s.id"
          :disabled="ws.launching.value !== null"
          @enter="ws.enter(s)"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.inspector {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.inspector__head {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  padding: 0 var(--nw-sp-2) 0 var(--nw-sp-4);
  border-bottom: 1px solid var(--nw-border);
}

.inspector__tabs {
  flex: 1;
}

.inspector__tabs :deep(.n-tabs-nav) {
  border-bottom: 0;
}

.inspector__body {
  flex: 1;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
}

.saves {
  display: grid;
  gap: 2px;
  padding: var(--nw-sp-3);
}

.muted {
  margin: 0;
  padding: var(--nw-sp-2);
  color: var(--nw-text-3);
}
</style>
