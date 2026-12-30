<script setup lang="ts">
/** 激励活动中心：公告、横幅、本月激励金，以及按标签分页的激励活动。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NPagination, NSpin, NTab, NTabs } from 'naive-ui'
import { Coins } from 'lucide-vue-next'
import { ok, type Result } from '@workbench/shared'
import type {
  IncentiveActivityCard,
  IncentiveOverview,
  IncentiveTag,
  Page
} from '../../../../../shared/dto/incentive'
import EmptyState from '../../../components/base/EmptyState.vue'
import { useLoader } from '../../../composables/use-request'
import { formatAmount } from '../format'
import { incentiveApi } from '../incentive-api'
import ActivityCard from './ActivityCard.vue'
import BannerStrip from './BannerStrip.vue'
import NoticeBar from './NoticeBar.vue'

const props = defineProps<{ overview: IncentiveOverview }>()
const emit = defineEmits<{ open: [id: string]; history: [] }>()
const { t } = useI18n()
const tag = ref<IncentiveTag | null>(props.overview.tags[0] ?? null)
const page = ref(1)
// 没有可见标签时网页端不请求活动列表
const list = useLoader(async (): Promise<Result<Page<IncentiveActivityCard>>> =>
  tag.value === null
    ? ok({ items: [], total: 0 })
    : incentiveApi.activities(tag.value, (page.value - 1) * 10)
)
const items = computed(() => list.data.value?.items ?? [])

const open = (url: string): void => void incentiveApi.openExternal(url)

watch(
  tag,
  () => {
    page.value = 1
    void list.load()
  },
  { immediate: true }
)
</script>

<template>
  <div class="center">
    <div class="center__top">
      <div class="center__left">
        <NoticeBar
          :notices="overview.notices"
          :interval-sec="overview.noticeIntervalSec"
          @open="open"
        />
        <BannerStrip :items="overview.banners" @open="open" />
      </div>
      <div class="fund nw-grad-frame nw-beam-top">
        <div class="fund__head">
          <span>{{ t('incentive.fund.title') }}</span>
          <NButton text size="small" class="fund__link" @click="emit('history')">{{
            t('incentive.fund.history')
          }}</NButton>
        </div>
        <div class="fund__value">
          <Coins :size="28" class="fund__icon" />
          <b>{{ formatAmount(overview.monthFund) }}</b>
        </div>
      </div>
    </div>
    <NTabs
      v-if="overview.tags.length"
      :value="tag ?? undefined"
      type="segment"
      size="small"
      class="center__tags"
      @update:value="(v: IncentiveTag) => (tag = v)"
    >
      <NTab v-for="x in overview.tags" :key="x" :name="x" :tab="t(`incentive.tags.${x}`)" />
    </NTabs>
    <NSpin :show="list.loading.value">
      <Transition name="nw-fade" mode="out-in">
        <div v-if="items.length" :key="`${tag}-${page}`" class="center__list">
          <ActivityCard
            v-for="(a, i) in items"
            :key="a.id"
            class="nw-rise"
            :style="{ '--i': i }"
            :activity="a"
            @open="emit('open', a.id)"
          />
        </div>
        <NCard v-else-if="list.data.value" key="empty">
          <EmptyState :title="t('incentive.center.empty')" />
        </NCard>
      </Transition>
    </NSpin>
    <NPagination
      v-if="(list.data.value?.total ?? 0) > 0"
      v-model:page="page"
      :page-size="10"
      :item-count="list.data.value?.total ?? 0"
      show-quick-jumper
      :prefix="
        ({ itemCount }: { itemCount?: number }) => t('incentive.total', { n: itemCount ?? 0 })
      "
      class="center__pages"
      @update:page="list.load()"
    />
  </div>
</template>

<style scoped>
.center {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--nw-sp-3);
}

.center__top {
  display: grid;
  grid-template-columns: minmax(0, 13fr) minmax(0, 11fr);
  gap: var(--nw-sp-3);
}

.center__left {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--nw-sp-3);
  align-content: start;
}

.fund {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 14px var(--nw-sp-4);
  border-radius: var(--nw-radius-lg);
  overflow: hidden;
}

.fund__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--nw-text-2);
}

.fund__link {
  color: var(--nw-text-3);
}

.fund__link:hover {
  color: var(--nw-text);
}

.fund__value {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-3);
  margin-top: var(--nw-sp-4);
  font-size: var(--nw-fs-xl);
  font-variant-numeric: tabular-nums;
}

.fund__icon {
  color: var(--nw-warning);
}

.center__tags {
  max-width: 640px;
}

.center__list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--nw-sp-3);
}

.center__pages {
  justify-content: flex-end;
}
</style>
