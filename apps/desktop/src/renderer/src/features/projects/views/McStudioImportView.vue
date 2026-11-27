<script setup lang="ts">
/** 从 MC Studio 导入：自动扫描下载目录，按类型分组多选作品，导入时显示每项进度与结果汇总。 */
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { isOk } from '@workbench/shared'
import { NButton } from 'naive-ui'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'
import LoadingSkeleton from '../../../components/base/LoadingSkeleton.vue'
import { ArrowLeft, FolderOpen } from 'lucide-vue-next'
import EmptyState from '../../../components/base/EmptyState.vue'
import PageHeader from '../../../components/base/PageHeader.vue'
import PageLayout from '../../../layouts/PageLayout.vue'
import ImportResult from '../components/mcstudio/ImportResult.vue'
import ImportToolbar from '../components/mcstudio/ImportToolbar.vue'
import ScanSource from '../components/mcstudio/ScanSource.vue'
import WorkGroup from '../components/mcstudio/WorkGroup.vue'
import { groupWorks } from '../composables/mcstudio-works'
import { useMcStudioImport, useMcStudioScan } from '../composables/use-mcstudio'
import { projectsApi } from '../projects-api'

const { t } = useI18n()
const router = useRouter()
const { scan, scanning, missingReason, detect, choose } = useMcStudioScan()
const works = () => scan.value?.works ?? []
const importer = useMcStudioImport(works)
const { selected, status, summary, importing, initGit, allSelected } = importer
const gitReady = ref(false)
const withGit = computed(() => works().filter((w) => w.hasGit && selected.value.has(w.key)).length)

const groups = computed(() => groupWorks(works()))
const missingItems = computed(() => (missingReason.value ? [missingReason.value] : []))

const back = (): void => void router.push({ name: 'projects' })
const open = (id: string): void => void router.push({ name: 'projectDetail', params: { id } })

async function detectGit(): Promise<void> {
  const result = await projectsApi.gitDetect()
  gitReady.value = isOk(result) && ['found', 'outdated'].includes(result.value.state)
  initGit.value = gitReady.value
}

onMounted(() => {
  void detect()
  void detectGit()
})
</script>

<template>
  <PageLayout>
    <PageHeader
      :title="t('projects.mcstudio.title')"
      :crumbs="[t('nav.groups.create'), t('nav.projects')]"
    >
      <template #meta>
        <span>{{ t('projects.mcstudio.desc') }}</span>
      </template>
      <template #actions>
        <NButton @click="back">
          <template #icon><ArrowLeft :size="14" /></template>
          {{ t('projects.actions.back') }}
        </NButton>
      </template>
    </PageHeader>

    <AsyncReveal :ready="!(!scan && scanning)">
      <template #placeholder>
        <div class="stack">
          <LoadingSkeleton :count="2" :height="96" />
        </div>
      </template>
      <EmptyState
        v-if="!scan"
        :title="t('projects.mcstudio.notFoundTitle')"
        :description="t('projects.mcstudio.notFoundDesc')"
        :items="missingItems"
      >
        <template #action>
          <NButton type="primary" :loading="scanning" @click="choose">
            <template #icon><FolderOpen :size="14" /></template>
            {{ t('projects.mcstudio.chooseDir') }}
          </NButton>
        </template>
      </EmptyState>
      <template v-else>
        <ScanSource :scan="scan" :scanning="scanning" @choose="choose" @rescan="detect" />
        <EmptyState v-if="groups.length === 0" :title="t('projects.mcstudio.emptyTitle')" />
        <template v-else>
          <ImportToolbar
            v-model:init-git="initGit"
            :count="selected.size"
            :all-selected="allSelected"
            :importing="importing"
            :git-ready="gitReady"
            :with-git="withGit"
            @toggle-all="importer.toggleAll"
            @start="importer.start"
          />
          <ImportResult v-if="summary" :summary="summary" @open="open" />
          <WorkGroup
            v-for="group in groups"
            :key="group.key"
            :group="group"
            :selected="selected"
            :status="status"
            :locked="importing"
            @toggle="importer.toggle"
          />
        </template>
      </template>
    </AsyncReveal>
  </PageLayout>
</template>

<style scoped>
.stack {
  display: grid;
  gap: var(--nw-sp-3);
}
</style>
