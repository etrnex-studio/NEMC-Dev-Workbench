<script setup lang="ts">
/** 创作 › 测试存档：按项目列出全部测试存档，可以启动、停止、重载、看日志、打开世界目录或删除。 */
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton } from 'naive-ui'
import { RefreshCw } from 'lucide-vue-next'
import type { TestSaveView } from '../../../../../shared/dto/testing'
import EmptyState from '../../../components/base/EmptyState.vue'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'
import LoadingSkeleton from '../../../components/base/LoadingSkeleton.vue'
import PageHeader from '../../../components/base/PageHeader.vue'
import PageLayout from '../../../layouts/PageLayout.vue'
import RemoveSaveDialog from '../components/detail/testing/RemoveSaveDialog.vue'
import TestSaveList from '../components/detail/testing/TestSaveList.vue'
import { useTesting } from '../composables/use-testing'

const { t } = useI18n()
const router = useRouter()
const testing = useTesting(ref(null))
const { overview, busy } = testing
const removing = ref<TestSaveView | null>(null)

/** 按项目分组；项目名取自项目列表，已移除的项目显示为未知项目。 */
const groups = computed(() => {
  const names = new Map((testing.projects.value?.projects ?? []).map((p) => [p.id, p.name]))
  const byProject = new Map<string, TestSaveView[]>()
  for (const s of overview.value?.saves ?? []) {
    byProject.set(s.projectId, [...(byProject.get(s.projectId) ?? []), s])
  }
  return [...byProject].map(([id, saves]) => ({
    id,
    known: names.has(id),
    name: names.get(id) ?? t('projects.saves.unknownProject'),
    saves
  }))
})

async function remove(): Promise<void> {
  if (removing.value && (await testing.remove(removing.value))) removing.value = null
}

const openProject = (id: string) =>
  void router.push({ name: 'projectDetail', params: { id }, query: { tab: 'testing' } })

onMounted(testing.load)
</script>

<template>
  <PageLayout>
    <PageHeader :title="t('nav.saves')" :crumbs="[t('nav.groups.create'), t('nav.saves')]">
      <template v-if="overview" #meta>
        <span>{{ t('projects.saves.count', { n: overview.saves.length }) }}</span>
        <span v-if="overview.devpack" class="mono">{{ overview.devpack.version }}</span>
      </template>
      <template #actions>
        <NButton :loading="testing.loading.value" @click="testing.load">
          <template #icon><RefreshCw :size="14" /></template>
          {{ t('projects.actions.refresh') }}
        </NButton>
      </template>
    </PageHeader>

    <AsyncReveal :ready="overview !== null">
      <template #placeholder>
        <div class="groups">
          <LoadingSkeleton :count="2" :height="160" />
        </div>
      </template>
      <template v-if="overview">
        <NAlert v-if="!overview.supported" type="info" :title="t('projects.testing.unsupported')" />
        <EmptyState
          v-else-if="groups.length === 0"
          class="nw-rise"
          :title="t('projects.saves.emptyTitle')"
          :description="t('projects.saves.emptyDesc')"
        >
          <template #action>
            <NButton @click="router.push({ name: 'projects' })">{{
              t('projects.saves.toProjects')
            }}</NButton>
          </template>
        </EmptyState>
        <div v-else class="groups">
          <TestSaveList
            v-for="(group, i) in groups"
            :key="group.id"
            class="nw-rise"
            :style="{ '--i': i }"
            :title="group.name"
            :saves="group.saves"
            :busy="busy"
            @enter="testing.enter"
            @stop="testing.stop"
            @reload="testing.reload"
            @logs="testing.openLogs"
            @open-world="testing.openWorld"
            @snapshot="testing.snapshot"
            @restore="testing.restore"
            @copy="testing.copy"
            @remove="removing = $event"
          >
            <template #extra>
              <NButton
                v-if="group.known"
                text
                type="primary"
                size="small"
                @click="openProject(group.id)"
              >
                {{ t('projects.saves.openProject') }}
              </NButton>
            </template>
          </TestSaveList>
        </div>
      </template>
    </AsyncReveal>

    <RemoveSaveDialog
      :show="removing !== null"
      :busy="busy !== null && busy === removing?.id"
      :name="removing?.name ?? ''"
      @close="removing = null"
      @submit="remove"
    />
  </PageLayout>
</template>

<style scoped>
.groups {
  display: grid;
  gap: var(--nw-sp-3);
}

.mono {
  font-family: var(--nw-mono);
}
</style>
