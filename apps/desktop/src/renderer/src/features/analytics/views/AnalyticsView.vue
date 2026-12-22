<script setup lang="ts">
/** 数据分析外壳：类别（手机版）与页面两级标签，记住上次停留的位置（docs/internal/platform/features/data-income.md §4.0）。 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NAlert, NBadge, NButton, NCard, NTab, NTabs, NTag } from 'naive-ui'
import type { AnalyticsTab } from '../../../../../shared/dto/analytics'
import EmptyState from '../../../components/base/EmptyState.vue'
import PageHeader from '../../../components/base/PageHeader.vue'
import { useLoader } from '../../../composables/use-request'
import PageLayout from '../../../layouts/PageLayout.vue'
import { readStorageJson, writeStorageJson } from '../../../lib/web-storage'
import { useBadgesStore } from '../../../stores/badges.store'
import { useSessionStore } from '../../../stores/session.store'
import { analyticsApi } from '../analytics-api'
import MonthPanel from '../components/MonthPanel.vue'
import PerformancePanel from '../components/PerformancePanel.vue'
import RefundPanel from '../components/RefundPanel.vue'
import SummaryPanel from '../components/SummaryPanel.vue'
import TrackPanel from '../components/TrackPanel.vue'
import WishlistPanel from '../components/WishlistPanel.vue'

type Page = 'track' | 'summary' | 'months' | 'wishlist' | 'refunds' | 'performance'

const PAGES: Readonly<Record<AnalyticsTab, readonly Page[]>> = {
  pe: ['track', 'summary', 'months', 'wishlist', 'refunds', 'performance'],
  adv: ['track', 'months'],
  lobby: ['track', 'months'],
  dape: ['track']
}
const TABS = Object.keys(PAGES) as AnalyticsTab[]
const LAST_KEY = 'nw.analytics.tabs'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const badges = useBadgesStore()
const context = useLoader(() => analyticsApi.context())
const badge = ref(false)

function markWishlistSeen(): void {
  badge.value = false
  void badges.refresh()
}

const remembered = (): { cat?: string; page?: string } =>
  readStorageJson<{ cat?: string; page?: string }>(LAST_KEY, { area: 'session' }) ?? {}

const tab = computed<AnalyticsTab>(() => {
  const wanted = route.query['cat'] ?? remembered().cat
  return TABS.find((x) => x === wanted) ?? 'pe'
})
const page = computed<Page>(() => {
  const wanted = route.query['page'] ?? remembered().page
  return PAGES[tab.value].find((x) => x === wanted) ?? 'track'
})

function go(cat: AnalyticsTab, next: Page): void {
  writeStorageJson(LAST_KEY, { cat, page: next }, { area: 'session' })
  void router.replace({ query: { cat, page: next } })
}

const accountKey = computed(() => session.view?.activeId ?? null)
watch(
  accountKey,
  (key) => {
    context.reset()
    badge.value = false
    if (key) void context.load()
  },
  { immediate: true }
)
watch(context.data, (c) => void (badge.value = c?.wishlistBadge ?? false))
watch(
  () => badges.badges.wishlistAnalysis,
  (hasBadge) => {
    if (hasBadge) badge.value = true
  }
)
</script>

<template>
  <PageLayout>
    <PageHeader :title="t('nav.analytics')" :crumbs="[t('nav.groups.data'), t('nav.analytics')]">
      <template #meta>
        <span>{{ t('analytics.meta') }}</span>
      </template>
    </PageHeader>
    <template v-if="accountKey && context.data.value?.signedIn && context.data.value.visible">
      <NAlert v-if="context.data.value.demo" type="info">{{ t('analytics.demoNotice') }}</NAlert>
      <NTabs
        :key="accountKey"
        :value="tab"
        type="line"
        @update:value="(v: AnalyticsTab) => go(v, 'track')"
      >
        <NTab v-for="c in TABS" :key="c" :name="c">{{ t(`analytics.categories.${c}`) }}</NTab>
      </NTabs>
      <div class="pages">
        <NTag :bordered="false" size="small">{{ t('analytics.platform') }}</NTag>
        <NTabs
          :value="page"
          type="segment"
          size="small"
          class="pages__tabs"
          @update:value="(v: Page) => go(tab, v)"
        >
          <NTab v-for="p in PAGES[tab]" :key="p" :name="p">
            <NBadge :show="p === 'wishlist' && badge" dot :offset="[6, -2]">
              {{ t(`analytics.pages.${p}`) }}
            </NBadge>
          </NTab>
        </NTabs>
      </div>
      <Transition name="nw-page" mode="out-in">
        <div :key="`${accountKey}-${tab}-${page}`">
          <TrackPanel v-if="page === 'track'" :tab="tab" />
          <SummaryPanel v-else-if="page === 'summary'" />
          <MonthPanel v-else-if="page === 'months'" :tab="tab" />
          <WishlistPanel v-else-if="page === 'wishlist'" :badge="badge" @seen="markWishlistSeen" />
          <RefundPanel v-else-if="page === 'refunds'" />
          <PerformancePanel v-else />
        </div>
      </Transition>
    </template>
    <NCard v-else-if="accountKey && context.data.value?.signedIn">
      <EmptyState :title="t('analytics.hidden.title')" :description="t('analytics.hidden.desc')" />
    </NCard>
    <NCard v-else-if="session.ready && !accountKey">
      <EmptyState
        :title="t('analytics.signedOut.title')"
        :description="t('analytics.signedOut.desc')"
      >
        <template #action>
          <NButton type="primary" @click="router.push({ name: 'login' })">{{
            t('analytics.signedOut.action')
          }}</NButton>
        </template>
      </EmptyState>
    </NCard>
  </PageLayout>
</template>

<style scoped>
.pages {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-3);
}

.pages__tabs {
  flex: 1;
  max-width: 640px;
}
</style>
