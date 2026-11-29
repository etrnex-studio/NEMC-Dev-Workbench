<script setup lang="ts">
/** 作品榜单：手游榜、手游热门飙升、热门搜索、新品热门；除热门搜索外按分类查看（docs/internal/platform/features/data-income.md §6）。 */
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NTab, NTabs, NTooltip } from 'naive-ui'
import type { RankCategory } from '../../../../../shared/dto/analytics'
import EmptyState from '../../../components/base/EmptyState.vue'
import PageHeader from '../../../components/base/PageHeader.vue'
import { useLoader } from '../../../composables/use-request'
import PageLayout from '../../../layouts/PageLayout.vue'
import { useSessionStore } from '../../../stores/session.store'
import ChartBoards from '../components/ChartBoards.vue'
import FreshBoard from '../components/FreshBoard.vue'
import HotTable from '../components/HotTable.vue'
import SearchTable from '../components/SearchTable.vue'
import { useRankCache, type RankCache } from '../composables/use-rank-cache'
import { rankApi } from '../rank-api'

const TABS = ['charts', 'hot', 'search', 'fresh'] as const
type Tab = (typeof TABS)[number]
const CATEGORIES: readonly RankCategory[] = ['mod', 'map', 'texture', 'lobby']

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const context = useLoader(() => rankApi.context())
const store = useRankCache()

const tab = computed<Tab>(() => TABS.find((x) => x === route.query['tab']) ?? 'charts')
const category = computed<RankCategory>(
  () => CATEGORIES.find((x) => x === route.query['category']) ?? 'mod'
)
const go = (next: { tab?: Tab; category?: RankCategory }): void =>
  void router.replace({ query: { tab: tab.value, category: category.value, ...next } })

const accountKey = computed(() => session.view?.activeId ?? null)
/** 缓存按账号区分，切换账号后重新请求。 */
const cache: RankCache = (key, call) => store(`${accountKey.value ?? ''}:${key}`, call)
watch(
  accountKey,
  (key) => {
    context.reset()
    if (key) void context.load()
  },
  { immediate: true }
)
</script>

<template>
  <PageLayout>
    <PageHeader :title="t('nav.rank')" :crumbs="[t('nav.groups.data'), t('nav.rank')]">
      <template #meta>
        <span>{{ t('analytics.rank.meta') }}</span>
      </template>
    </PageHeader>
    <template v-if="accountKey">
      <NTabs :key="accountKey" :value="tab" type="line" @update:value="(v: Tab) => go({ tab: v })">
        <NTab v-for="x in TABS" :key="x" :name="x">
          <NTooltip v-if="x === 'fresh'">
            <template #trigger>{{ t(`analytics.rank.tabs.${x}`) }}</template>
            {{ t('analytics.rank.freshHint') }}
          </NTooltip>
          <template v-else>{{ t(`analytics.rank.tabs.${x}`) }}</template>
        </NTab>
      </NTabs>
      <NTabs
        v-if="tab !== 'search'"
        :value="category"
        type="segment"
        size="small"
        class="categories"
        @update:value="(v: RankCategory) => go({ category: v })"
      >
        <NTab v-for="c in CATEGORIES" :key="c" :name="c">{{
          t(`analytics.rank.categories.${c}`)
        }}</NTab>
      </NTabs>
      <Transition name="nw-page" mode="out-in">
        <div :key="`${accountKey}-${tab}-${tab === 'search' ? '' : category}`">
          <ChartBoards v-if="tab === 'charts'" :category="category" :cache="cache" />
          <NCard v-else-if="tab === 'hot'" size="small">
            <HotTable
              :category="category"
              :cache="cache"
              :type-names="context.data.value?.typeNames ?? {}"
            />
          </NCard>
          <NCard v-else-if="tab === 'search'" size="small"><SearchTable /></NCard>
          <NCard v-else size="small"><FreshBoard :category="category" :cache="cache" /></NCard>
        </div>
      </Transition>
    </template>
    <NCard v-else-if="session.ready">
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
.categories {
  width: auto;
  max-width: 420px;
}
</style>
