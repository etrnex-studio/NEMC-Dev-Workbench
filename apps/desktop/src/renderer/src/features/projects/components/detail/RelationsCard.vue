<script setup lang="ts">
/**
 * 前置模组：添加的前置记在 .mcwb 并写入本项目 manifest 的依赖；manifest 中识别到的可以一键记录，本机没有的标为缺失。
 * readonly 用于概览：只列出前置，编辑入口跳到信息页。
 */
import { computed, onMounted, ref, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NSelect, NTag } from 'naive-ui'
import { ExternalLink, Pencil, Plus } from 'lucide-vue-next'
import type { ProjectDetail } from '../../../../../../shared/dto/projects'
import ProjectCover from '../../../../components/domain/ProjectCover.vue'
import { usePrerequisites } from '../../composables/use-prerequisites'
import { projectsApi } from '../../projects-api'
import CardTitle from '../../../../components/base/CardTitle.vue'

const props = defineProps<{ project: ProjectDetail; readonly?: boolean }>()
const emit = defineEmits<{ changed: [detail: ProjectDetail]; edit: [] }>()
const { t } = useI18n()
const pre = usePrerequisites(toRef(props, 'project'), (next) => emit('changed', next))
const picked = ref<string | null>(null)

const options = computed(() => pre.candidates.value.map((p) => ({ label: p.name, value: p.id })))

async function add(): Promise<void> {
  if (!picked.value) return
  await pre.add(picked.value)
  picked.value = null
}

// 前置的封面来自本机项目列表；有前置时才读取
onMounted(() => {
  if (props.project.prerequisites.length) void pre.loadCandidates()
})
</script>

<template>
  <NCard :size="readonly ? 'small' : undefined">
    <template #header>
      <CardTitle :title="t('projects.prereq.title')" :help="t('projects.prereq.note')" />
    </template>
    <template #header-extra>
      <NButton v-if="readonly" size="small" text type="primary" @click="emit('edit')">
        <template #icon><Pencil :size="12" /></template>
        {{ t('projects.prereq.edit') }}
      </NButton>
      <div v-else class="add">
        <NSelect
          v-model:value="picked"
          size="small"
          filterable
          class="add__select"
          :options="options"
          :placeholder="t('projects.prereq.addPlaceholder')"
          @focus="pre.loadCandidates"
        />
        <NButton size="small" :disabled="!picked" :loading="pre.busy.value" @click="add">
          <template #icon><Plus :size="14" /></template>
          {{ t('projects.prereq.add') }}
        </NButton>
      </div>
    </template>
    <div v-if="project.prerequisites.length" class="list" :class="{ 'is-compact': readonly }">
      <div v-for="p in project.prerequisites" :key="p.project" class="item">
        <ProjectCover
          :icon-url="pre.byId.value.get(p.project)?.iconUrl ?? ''"
          :name="p.name"
          :type="pre.byId.value.get(p.project)?.type ?? null"
          :preset="pre.byId.value.get(p.project)?.coverPreset ?? 0"
          :size="28"
        />
        <span class="item__name">{{ p.name }}</span>
        <NTag v-if="!p.present" size="small" :bordered="false" type="warning">
          {{ t('projects.prereq.missing') }}
        </NTag>
        <NTag v-else-if="p.source === 'manifest'" size="small" :bordered="false">
          {{ t('projects.prereq.fromManifest') }}
        </NTag>
        <NButton
          v-if="!p.present && p.repo"
          size="small"
          text
          type="primary"
          @click="projectsApi.openExternal(p.repo)"
        >
          <template #icon><ExternalLink :size="12" /></template>
          {{ t('projects.prereq.openRepo') }}
        </NButton>
        <template v-if="!readonly">
          <NButton
            v-if="p.source === 'manifest'"
            size="small"
            text
            type="primary"
            :disabled="pre.busy.value"
            @click="pre.add(p.project)"
          >
            {{ t('projects.prereq.record') }}
          </NButton>
          <NButton
            size="small"
            text
            type="error"
            :disabled="pre.busy.value"
            @click="pre.remove(p.project, p.name)"
          >
            {{ t('projects.prereq.remove') }}
          </NButton>
        </template>
      </div>
    </div>
    <p v-else class="muted">{{ t('projects.prereq.empty') }}</p>
  </NCard>
</template>

<style scoped>
.add {
  display: flex;
  gap: var(--nw-sp-2);
}

.add__select {
  width: 220px;
}

.list {
  display: grid;
  gap: var(--nw-sp-2);
}

/* 概览里只读：两列排开，名称单行截断 */
.list.is-compact {
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  column-gap: var(--nw-sp-4);
}

.item {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.item__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.muted {
  margin: 0;
  color: var(--nw-text-3);
}

.note {
  margin: var(--nw-sp-3) 0 0;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}
</style>
