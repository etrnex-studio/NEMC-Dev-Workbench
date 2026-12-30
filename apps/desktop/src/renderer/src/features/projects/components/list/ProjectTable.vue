<script setup lang="ts">
/** 项目的列表视图：单击选中，双击打开。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NDataTable } from 'naive-ui'
import type { ProjectCard } from '../../../../../../shared/dto/projects'
import { tableScrollX } from '../../../../components/base/table-width'
import type { PlatformMap } from '../../project-platform'
import { projectColumns } from './project-columns'
import type { RelationCounts } from '../../project-filters'

const props = defineProps<{
  projects: readonly ProjectCard[]
  platform: PlatformMap
  rel: (id: string) => RelationCounts
  selected: string | null
}>()
const emit = defineEmits<{ select: [id: string]; open: [project: ProjectCard] }>()
const { t } = useI18n()

const columns = computed(() =>
  projectColumns({
    t: (key, values) => (values ? t(key, values) : t(key)),
    now: Date.now(),
    platform: props.platform,
    rel: props.rel
  })
)
const scrollX = computed(() => tableScrollX(columns.value))

const rowProps = (row: ProjectCard) => ({
  class: [
    row.health === 'ok' ? 'is-openable' : 'is-broken',
    row.id === props.selected ? 'is-selected' : ''
  ],
  onClick: () => emit('select', row.id),
  onDblclick: () => row.health === 'ok' && emit('open', row)
})
</script>

<template>
  <NDataTable
    class="ptable"
    size="small"
    :columns="columns"
    :data="projects as ProjectCard[]"
    :row-key="(row: ProjectCard) => row.id"
    :row-props="rowProps"
    :scroll-x="scrollX"
    table-layout="fixed"
    :bordered="false"
  />
</template>

<style scoped>
.ptable :deep(.n-data-table-td) {
  user-select: none;
}

.ptable :deep(.is-openable) {
  cursor: pointer;
}

.ptable :deep(.is-selected td) {
  background: var(--nw-primary-soft);
}

.ptable :deep(.pcell__sub),
.ptable :deep(.muted) {
  color: var(--nw-text-3);
  font-size: 12px;
}

.ptable :deep(.rcell) {
  display: flex;
  gap: 4px;
}

.ptable :deep(.is-broken) {
  opacity: 0.7;
}

.ptable :deep(.pcell) {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.ptable :deep(.pcell__text) {
  min-width: 0;
  overflow: hidden;
}

.ptable :deep(.pcell__name) {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-1);
  min-width: 0;
  font-weight: 600;
}

.ptable :deep(.pcell__name > span:first-child),
.ptable :deep(.pcell__path) {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ptable :deep(.pcell__path) {
  color: var(--nw-text-3);
  font-family: var(--nw-mono);
  font-size: 12px;
}

.ptable :deep(.gcell) {
  display: flex;
  align-items: center;
  min-width: 0;
}

.ptable :deep(.gcell__branch) {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ptable :deep(.gcell__dirty) {
  flex: none;
  margin-left: 4px;
  color: var(--nw-warning);
  white-space: nowrap;
}

.ptable :deep(.mono) {
  font-family: var(--nw-mono);
}

.ptable :deep(.muted) {
  color: var(--nw-text-3);
}
</style>
