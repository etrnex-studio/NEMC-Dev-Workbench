<script setup lang="ts">
/**
 * 项目页：页头为统计与图标操作；两行工具栏（搜索与筛选、分组与视图）；
 * 卡片 / 列表 / 关系图三种视图；右侧面板为选中项目的详情或全部测试存档。
 */
import { computed, onBeforeUnmount, provide, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NTooltip } from 'naive-ui'
import { FolderOpen, PanelRight, Plus, RefreshCw } from 'lucide-vue-next'
import type { ProjectCard } from '../../../../../shared/dto/projects'
import EmptyState from '../../../components/base/EmptyState.vue'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'
import LoadingSkeleton from '../../../components/base/LoadingSkeleton.vue'
import PageHeader from '../../../components/base/PageHeader.vue'
import PageLayout from '../../../layouts/PageLayout.vue'
import { useSessionStore } from '../../../stores/session.store'
import CreateProjectDialog from '../components/CreateProjectDialog.vue'
import BindPickerDialog from '../components/detail/BindPickerDialog.vue'
import ProjectInspector from '../components/inspector/ProjectInspector.vue'
import LibrarySetupCard from '../components/LibrarySetupCard.vue'
import ProjectGraph from '../components/list/ProjectGraph.vue'
import ProjectGrid from '../components/list/ProjectGrid.vue'
import ProjectTable from '../components/list/ProjectTable.vue'
import ProjectsToolbar from '../components/list/ProjectsToolbar.vue'
import { usePlatformInfo } from '../composables/use-platform-info'
import { useProjectList } from '../composables/use-project-list'
import { useProjects } from '../composables/use-projects'
import { useProjectsWorkspace } from '../composables/use-projects-workspace'
import { WORKSPACE } from '../composables/use-workspace'
import type { RelationCounts } from '../project-filters'
import { projectsApi } from '../projects-api'

const { t } = useI18n()
const projects = useProjects()
const { overview, loading, settingUp } = projects
const creating = ref(false)
const binding = ref<ProjectCard | null>(null)

const configured = computed(() => overview.value?.library.configured === true)
const all = computed(() => overview.value?.projects ?? [])
const relations = computed(() => overview.value?.relations ?? [])
const missing = computed(() => overview.value?.missing ?? [])
const boundIds = computed(() => [...new Set(all.value.flatMap((p) => p.componentIds))])
const platform = usePlatformInfo(boundIds)
const ctx = computed(() => ({ platform: platform.map.value, relations: relations.value }))
const list = useProjectList(all, ctx)
const { state, counts, filtered, groups, selectedProject } = list

const workspace = useProjectsWorkspace({
  cards: all,
  platform: platform.map,
  relations,
  missing,
  editorAvailable: computed(() => overview.value?.editorAvailable ?? false),
  reload: projects.load,
  bind: (p) => (binding.value = p),
  showGraph: () => (state.view = 'graph')
})
provide(WORKSPACE, workspace)

const bound = computed(() => all.value.filter((p) => p.bindingCount > 0).length)
const relOf = (id: string): RelationCounts => ({
  depends: relations.value.filter((r) => r.from === id).length,
  dependents: relations.value.filter((r) => r.to === id).length,
  missing: missing.value.filter((m) => m.from === id).length
})
const open = (p: ProjectCard): void => workspace.act(p, 'open')
const openId = (id: string): void => {
  const found = workspace.byId(id)
  if (found) open(found)
}

function refresh(): void {
  void projects.load()
  void platform.refresh()
}

async function bindTo(componentId: string): Promise<void> {
  if (binding.value && (await workspace.bindTo(binding.value.id, componentId))) binding.value = null
}

// 绑定是否属于当前账号由主进程判断，切换账号或外部变更项目时重新读取
const session = useSessionStore()
const accountKey = computed(() => session.view?.activeId ?? 'none')
watch(accountKey, () => void projects.load(), { immediate: true })
onBeforeUnmount(projectsApi.onChanged(() => void projects.load()))
</script>

<template>
  <PageLayout>
    <PageHeader :title="t('nav.projects')">
      <template v-if="overview && configured" #meta>
        <span>{{ t('projects.list.local', { n: all.length }) }}</span>
        <span>{{ t('projects.list.boundCount', { n: bound }) }}</span>
        <span>{{ t('projects.list.relationCount', { n: relations.length }) }}</span>
      </template>
      <template #actions>
        <NTooltip>
          <template #trigger>
            <NButton
              quaternary
              :loading="loading"
              :aria-label="t('projects.actions.refresh')"
              @click="refresh"
            >
              <template #icon><RefreshCw :size="16" /></template>
            </NButton>
          </template>
          {{ t('projects.actions.refresh') }}
        </NTooltip>
        <NTooltip v-if="configured">
          <template #trigger>
            <NButton
              quaternary
              :aria-label="t('projects.actions.openLibrary')"
              @click="projects.openLibrary"
            >
              <template #icon><FolderOpen :size="16" /></template>
            </NButton>
          </template>
          {{ t('projects.actions.openLibrary') }}
        </NTooltip>
        <NTooltip>
          <template #trigger>
            <NButton
              quaternary
              :aria-label="t('projects.inspector.toggle')"
              @click="state.inspector.open = !state.inspector.open"
            >
              <template #icon><PanelRight :size="16" /></template>
            </NButton>
          </template>
          {{
            state.inspector.open ? t('projects.inspector.collapse') : t('projects.inspector.expand')
          }}
        </NTooltip>
      </template>
    </PageHeader>

    <AsyncReveal :ready="!(!overview && loading)">
      <template #placeholder>
        <div class="grid">
          <LoadingSkeleton :count="6" :height="230" />
        </div>
      </template>
      <EmptyState v-if="!overview" :title="t('projects.list.loadFailed')">
        <template #action>
          <NButton @click="projects.load">{{ t('projects.actions.retry') }}</NButton>
        </template>
      </EmptyState>
      <LibrarySetupCard
        v-else-if="!configured"
        :path="overview.library.path"
        :busy="settingUp"
        @confirm="projects.confirmLibrary"
        @choose="projects.chooseLibrary"
      />
      <EmptyState
        v-else-if="all.length === 0"
        class="nw-rise"
        :title="t('projects.list.emptyTitle')"
        :description="t('projects.list.emptyDesc')"
      >
        <template #action>
          <NButton type="primary" @click="creating = true">
            <template #icon><Plus :size="14" /></template>
            {{ t('projects.actions.create') }}
          </NButton>
        </template>
      </EmptyState>
      <template v-else>
        <ProjectsToolbar
          v-model:keyword="state.keyword"
          v-model:filter="state.filter"
          v-model:grouping="state.grouping"
          v-model:view="state.view"
          v-model:highlight="state.highlight"
          :counts="counts"
        />
        <EmptyState
          v-if="filtered.length === 0"
          class="nw-rise"
          :title="t('projects.list.noMatch')"
          :description="t('projects.list.noMatchDesc')"
        />
        <ProjectTable
          v-else-if="state.view === 'list'"
          :projects="filtered"
          :platform="platform.map.value"
          :rel="relOf"
          :selected="state.selected"
          @select="list.select"
          @open="open"
        />
        <ProjectGraph
          v-else-if="state.view === 'graph'"
          :projects="filtered"
          :relations="relations"
          :selected="state.selected"
          :highlight="state.highlight"
          @select="list.select"
          @open="openId"
        />
        <ProjectGrid
          v-else
          :groups="groups"
          :grouping="state.grouping"
          :selected="state.selected"
          :highlight="state.highlight"
          :rel="relOf"
          :is-collapsed="list.isCollapsed"
          @toggle="list.toggle"
          @select="list.select"
          @create="creating = true"
        />
      </template>
    </AsyncReveal>

    <template v-if="configured && all.length && state.inspector.open" #aside>
      <ProjectInspector
        v-model:tab="state.inspector.tab"
        :project="selectedProject"
        @collapse="state.inspector.open = false"
        @select="list.select"
      />
    </template>

    <CreateProjectDialog
      :show="creating"
      :git-available="overview?.gitAvailable ?? false"
      :github-signed-in="overview?.githubSignedIn ?? false"
      @close="creating = false"
      @created="projects.load"
    />
    <BindPickerDialog
      :show="binding !== null"
      :busy="workspace.binding.value"
      :bound="binding?.componentIds ?? []"
      :project-type="binding?.type ?? null"
      @close="binding = null"
      @submit="bindTo"
    />
  </PageLayout>
</template>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: var(--nw-sp-3);
}
</style>
