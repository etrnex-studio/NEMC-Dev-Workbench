<script setup lang="ts">
/** 工具 › 开发包：概览与启动参数、版本列表（启动、设为默认、完整性校验）（docs/architecture/devpacks.md §5）。 */
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NSpin } from 'naive-ui'
import { FolderPlus, RefreshCw } from 'lucide-vue-next'
import EmptyState from '../../../components/base/EmptyState.vue'
import CardTitle from '../../../components/base/CardTitle.vue'
import PageHeader from '../../../components/base/PageHeader.vue'
import PageLayout from '../../../layouts/PageLayout.vue'
import DevPackNotices from '../components/DevPackNotices.vue'
import DevPackOverviewCard from '../components/DevPackOverviewCard.vue'
import DevPackRow from '../components/DevPackRow.vue'
import DevPackVerifyPanel from '../components/DevPackVerifyPanel.vue'
import { useDevPacks } from '../composables/use-devpacks'
import { useDevPackVerify } from '../composables/use-devpack-verify'
import { devpackNotices } from '../devpack-notices'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'

const { t } = useI18n()
const packs = useDevPacks()
const verify = useDevPackVerify()

const overview = computed(() => packs.overview.value)
const supported = computed(() => overview.value?.supported ?? true)
const pinned = computed(() => overview.value?.defaultVersion?.explicit ?? false)
/** 只按版本高低排列（新版本在上）；默认版本不改变位置，只以高亮区分。 */
const ordered = computed(() => overview.value?.versions ?? [])
const notices = computed(() => (overview.value ? devpackNotices(overview.value) : []))

onMounted(packs.rescan)
</script>

<template>
  <PageLayout>
    <PageHeader :title="t('nav.devpacks')" :crumbs="[t('nav.groups.tools'), t('nav.devpacks')]">
      <template #meta>
        <span>{{ t('devpacks.intro') }}</span>
      </template>
      <template v-if="supported" #actions>
        <NButton :loading="packs.loading.value" @click="packs.rescan">
          <template #icon><RefreshCw :size="16" /></template>
          {{ t('devpacks.actions.rescan') }}
        </NButton>
        <NButton type="primary" :disabled="packs.loading.value" @click="packs.addDir">
          <template #icon><FolderPlus :size="16" /></template>
          {{ t('devpacks.actions.addDir') }}
        </NButton>
      </template>
    </PageHeader>

    <AsyncReveal :ready="overview !== null">
      <template #placeholder>
        <NSpin class="devpacks__loading" />
      </template>
      <template v-if="overview">
        <NCard v-if="!overview.supported">
          <EmptyState
            :title="t('devpacks.unsupported.title')"
            :description="t('devpacks.unsupported.desc')"
          />
        </NCard>
        <template v-else>
          <DevPackNotices
            v-if="notices.length"
            class="nw-rise"
            :notices="notices"
            :studio-available="overview.studioAvailable"
            :busy="packs.loading.value"
            @open-studio="packs.openStudio"
            @set-default="packs.setDefault"
          />
          <DevPackOverviewCard
            class="nw-rise"
            :style="{ '--i': 0 }"
            :overview="overview"
            :busy="packs.loading.value"
            @remove-dir="packs.removeDir"
            @reset-default="packs.resetDefault"
            @save-args="packs.saveLaunchArgs"
            @open-studio="packs.openStudio"
          />
          <NCard v-if="ordered.length" size="small" class="nw-rise" :style="{ '--i': 1 }">
            <template #header>
              <CardTitle
                :title="t('devpacks.list.title', { n: ordered.length })"
                :help="t('devpacks.list.note')"
              />
            </template>
            <div class="devpacks__list">
              <template v-for="(version, i) in ordered" :key="version.path">
                <DevPackRow
                  class="nw-rise"
                  :style="{ '--i': i + 1 }"
                  :version="version"
                  :pinned="pinned && version.isDefault"
                  :launching="packs.launching.value === version.path"
                  :verify-disabled="verify.running.value"
                  :size="packs.sizeOf(version.path)"
                  :verify-failed="verify.failed.value.has(version.path)"
                  @launch="packs.launch(version)"
                  @set-default="packs.setDefault(version)"
                  @open="packs.openFolder(version)"
                  @verify="verify.start(version)"
                />
                <DevPackVerifyPanel
                  v-if="verify.target.value?.path === version.path"
                  class="devpacks__verify"
                  :version="verify.target.value.version"
                  :progress="verify.progress.value"
                  :result="verify.result.value"
                  @cancel="verify.cancel"
                  @dismiss="verify.dismiss"
                />
              </template>
            </div>
          </NCard>
          <NCard v-else class="nw-rise" :style="{ '--i': 1 }">
            <EmptyState :title="t('devpacks.empty.title')" :description="t('devpacks.empty.desc')">
              <template #action>
                <div class="devpacks__empty-actions">
                  <NButton type="primary" :disabled="packs.loading.value" @click="packs.addDir">
                    {{ t('devpacks.actions.addDir') }}
                  </NButton>
                  <NButton :loading="packs.loading.value" @click="packs.rescan">
                    {{ t('devpacks.actions.rescan') }}
                  </NButton>
                  <NButton :disabled="!overview.studioAvailable" @click="packs.openStudio">
                    {{ t('devpacks.actions.openStudio') }}
                  </NButton>
                </div>
              </template>
            </EmptyState>
          </NCard>
        </template>
      </template>
    </AsyncReveal>
  </PageLayout>
</template>

<style scoped>
.devpacks__loading {
  justify-self: center;
  padding: var(--nw-sp-6);
}

.devpacks__list {
  display: grid;
  gap: 2px;
}

.devpacks__verify {
  margin: var(--nw-sp-1) 0 var(--nw-sp-2);
}

.devpacks__empty-actions {
  display: flex;
  gap: var(--nw-sp-2);
}
</style>
