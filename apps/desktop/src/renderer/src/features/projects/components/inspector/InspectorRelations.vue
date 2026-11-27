<script setup lang="ts">
/**
 * 关系：本项目依赖的项目、依赖本项目的项目；每项显示对方的封面、名称与版本要求，点击选中对方。
 * 记在 .mcwb 中但本机没有登记的前置标为缺失。
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'
import { CircleAlert, Network, TriangleAlert } from 'lucide-vue-next'
import type { ProjectCard, ProjectRelationView } from '../../../../../../shared/dto/projects'
import ProjectCover from '../../../../components/domain/ProjectCover.vue'
import { useWorkspace } from '../../composables/use-workspace'
import MarqueeText from '../../../../components/base/MarqueeText.vue'
import RelationChip from '../RelationChip.vue'
import InspectorSection from './InspectorSection.vue'

const props = defineProps<{ project: ProjectCard }>()
const emit = defineEmits<{ select: [id: string] }>()
const { t } = useI18n()
const ws = useWorkspace()

interface Item {
  readonly relation: ProjectRelationView
  readonly other: ProjectCard | undefined
}

const items = (pick: (r: ProjectRelationView) => string | null): Item[] =>
  ws.relations.value.flatMap((r) => {
    const id = pick(r)
    return id ? [{ relation: r, other: ws.byId(id) }] : []
  })
const depends = computed(() => items((r) => (r.from === props.project.id ? r.to : null)))
const dependents = computed(() => items((r) => (r.to === props.project.id ? r.from : null)))
const missing = computed(() => ws.missing.value.filter((m) => m.from === props.project.id))
const count = computed(() => depends.value.length + dependents.value.length + missing.value.length)
const groups = computed(() => [
  {
    key: 'depends',
    label: t('projects.inspector.dependsOn'),
    hint: t('projects.inspector.dependsOnHint'),
    list: depends.value
  },
  {
    key: 'dependents',
    label: t('projects.inspector.dependedBy'),
    hint: t('projects.inspector.dependedByHint'),
    list: dependents.value
  }
])
</script>

<template>
  <InspectorSection :title="t('projects.inspector.relations')" :count="count">
    <template #icon><Network :size="14" /></template>
    <template v-if="count" #extra>
      <NButton text type="primary" size="small" @click="ws.showGraph">
        {{ t('projects.views.graph') }}
      </NButton>
    </template>
    <p v-if="!count" class="muted">{{ t('projects.inspector.noRelations') }}</p>
    <template v-for="g in groups" :key="g.key">
      <div v-if="g.list.length" class="group">
        <span class="group__label"><RelationChip :label="g.label" />{{ g.hint }}</span>
        <button
          v-for="item in g.list"
          :key="item.other?.id ?? item.relation.to"
          type="button"
          class="item"
          @click="item.other && emit('select', item.other.id)"
        >
          <ProjectCover
            :icon-url="item.other?.iconUrl ?? ''"
            :name="item.other?.name ?? '?'"
            :type="item.other?.type ?? null"
            :preset="item.other?.coverPreset ?? 0"
            :size="28"
          />
          <MarqueeText class="item__name" :text="item.other?.name ?? '-'" />
          <span class="item__meta" :class="{ 'is-bad': !item.relation.ok }">
            <CircleAlert v-if="!item.relation.ok" :size="12" />
            {{ `≥ ${item.relation.constraint}` }}
          </span>
        </button>
      </div>
    </template>
    <div v-if="missing.length" class="group">
      <span class="group__label is-missing">
        <TriangleAlert :size="12" />{{ t('projects.prereq.missingHint') }}
      </span>
      <div v-for="m in missing" :key="m.project" class="item is-missing" :title="m.repo ?? ''">
        <ProjectCover icon-url="" :name="m.name" :type="null" :size="28" />
        <MarqueeText class="item__name" :text="m.name" />
        <span class="item__meta">{{ t('projects.prereq.missing') }}</span>
      </div>
    </div>
  </InspectorSection>
</template>

<style scoped>
.group {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
}

.group__label {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--nw-text-3);
  font-size: 12px;
}

.item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 4px 8px;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-sm);
  background: transparent;
  color: var(--nw-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.item:hover {
  border-color: var(--nw-text-3);
}

.item__name {
  flex: 1;
}

.item__meta {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: var(--nw-text-3);
  font-family: var(--nw-mono);
  font-size: 12px;
}

.item__meta.is-bad {
  color: var(--nw-warning);
}

.group__label.is-missing {
  color: var(--nw-warning);
}

.item.is-missing {
  border-style: dashed;
  cursor: default;
}

.muted {
  margin: 0;
  color: var(--nw-text-3);
}
</style>
