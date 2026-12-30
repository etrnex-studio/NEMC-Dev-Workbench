<script setup lang="ts">
/** 项目页工具栏：第一行搜索与带计数的筛选标签；第二行分组、视图、高亮关联项目与关系图例。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NSwitch, NTab, NTabs, NTooltip } from 'naive-ui'
import { LayoutGrid, List, Network } from 'lucide-vue-next'
import FilterChip from '../../../../components/base/FilterChip.vue'
import SearchInput from '../../../../components/base/SearchInput.vue'
import { PROJECT_FILTERS, type ProjectFilter, type ProjectGrouping } from '../../project-filters'

export type ProjectView = 'grid' | 'list' | 'graph'

const props = defineProps<{ counts: Record<ProjectFilter, number> }>()
const keyword = defineModel<string>('keyword', { required: true })
const filter = defineModel<ProjectFilter>('filter', { required: true })
const grouping = defineModel<ProjectGrouping>('grouping', { required: true })
const view = defineModel<ProjectView>('view', { required: true })
const highlight = defineModel<boolean>('highlight', { required: true })
const { t } = useI18n()

const GROUPINGS: readonly ProjectGrouping[] = ['time', 'status', 'series']
const VIEWS = [
  { key: 'grid', icon: LayoutGrid },
  { key: 'list', icon: List },
  { key: 'graph', icon: Network }
] as const

/** “需处理”只在有异常项目时出现。 */
const shown = (f: ProjectFilter): boolean => f !== 'attention' || props.counts.attention > 0

const searchHints = computed(() => [
  t('projects.toolbar.searchHints.name'),
  t('projects.toolbar.searchHints.category'),
  t('projects.toolbar.searchHints.path'),
  t('projects.toolbar.searchHints.component')
])
</script>

<template>
  <div v-nw-reflow class="toolbar">
    <div class="toolbar__filters">
      <template v-for="f in PROJECT_FILTERS" :key="f">
        <FilterChip
          v-if="shown(f)"
          :label="t(`projects.filters.${f}`)"
          :count="counts[f]"
          :active="filter === f"
          @select="filter = f"
        />
      </template>
    </div>
    <div class="toolbar__controls">
      <SearchInput
        v-model:value="keyword"
        size="small"
        class="toolbar__search"
        :placeholder="t('projects.toolbar.search')"
        :placeholders="searchHints"
      />
      <NTabs v-model:value="grouping" type="segment" size="small" class="toolbar__segment">
        <NTab v-for="g in GROUPINGS" :key="g" :name="g">{{ t(`projects.groupBy.${g}`) }}</NTab>
      </NTabs>
      <NTabs v-model:value="view" type="segment" size="small" class="toolbar__segment">
        <NTab v-for="v in VIEWS" :key="v.key" :name="v.key">
          <NTooltip>
            <template #trigger><component :is="v.icon" :size="14" /></template>
            {{ t(`projects.views.${v.key}`) }}
          </NTooltip>
        </NTab>
      </NTabs>
      <NTooltip>
        <template #trigger>
          <label class="toolbar__switch">
            <NSwitch v-model:value="highlight" size="small" />
            <span>{{ t('projects.toolbar.highlight') }}</span>
          </label>
        </template>
        {{ t('projects.relations.depends') }}
      </NTooltip>
    </div>
  </div>
</template>

<style scoped>
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-2) var(--nw-sp-3);
  padding-bottom: var(--nw-sp-3);
  border-bottom: 1px solid var(--nw-border);
}

.toolbar__filters,
.toolbar__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2);
}

.toolbar__filters {
  gap: 2px;
}

.toolbar__search {
  width: 196px;
}

.toolbar__segment {
  width: auto;
}

.toolbar__switch {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-2);
  white-space: nowrap;
  cursor: pointer;
}
</style>
