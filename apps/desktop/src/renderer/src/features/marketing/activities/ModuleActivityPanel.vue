<script setup lang="ts">
/** 作品活动：活动列表（设置了外链的直接打开外部页面）与活动详情。 */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NPagination, NTag } from 'naive-ui'
import type { ActivityCandidate, ReviewActivityItem } from '../../../../../shared/dto/marketing'
import EmptyState from '../../../components/base/EmptyState.vue'
import { useLoader } from '../../../composables/use-request'
import { formatDate } from '../../../lib/date-format'
import { useBadgesStore } from '../../../stores/badges.store'
import { activitiesApi } from './activities-api'
import ReviewJoinDialog from './ReviewJoinDialog.vue'
import ReviewModuleBlock from './ReviewModuleBlock.vue'

const { t } = useI18n()
const badges = useBadgesStore()
const page = ref(1)
const list = useLoader(() => activitiesApi.reviewList((page.value - 1) * 10))
const detailId = ref<string | null>(null)
const detail = useLoader(() => activitiesApi.reviewDetail(detailId.value ?? ''))
const joinTarget = ref<{ activityId: string; moduleId: string; item: ActivityCandidate } | null>(
  null
)
const blocks = ref<InstanceType<typeof ReviewModuleBlock>[]>([])
const THIRTY_DAYS = 30 * 86_400_000

type Times = { beginAt: number | null; endAt: number | null; applyEndAt: number | null }
const ended = (a: Times) => a.endAt !== null && a.endAt < Date.now()
const signEnded = (a: Times) => a.applyEndAt !== null && a.applyEndAt < Date.now()
const isNew = (a: Times) =>
  !signEnded(a) && a.beginAt !== null && a.beginAt > Date.now() - THIRTY_DAYS
const signClosed = computed(() => (detail.data.value ? signEnded(detail.data.value) : true))

const pageCount = computed(() => Math.max(1, Math.ceil((list.data.value?.total ?? 0) / 10)))

function turn(step: number): void {
  page.value += step
  void list.load()
}

async function open(a: ReviewActivityItem): Promise<void> {
  if (a.outerLink) return void (await activitiesApi.openExternal(a.outerLink))
  detailId.value = a.id
  await detail.load()
}

function back(): void {
  detailId.value = null
  detail.data.value = null
}

function done(): void {
  joinTarget.value = null
  blocks.value.forEach((b) => void b.reload())
  void badges.refresh()
}

onMounted(async () => {
  await list.load()
  if (!list.data.value) return
  // 作品活动没有独立的清除接口：进入列表页后按网页端策略本地消红点并同步服务端状态
  badges.markReviewActivitySeen()
  void badges.refresh()
})
</script>

<template>
  <div class="review">
    <template v-if="detailId && detail.data.value">
      <div class="review__bar">
        <NButton size="small" @click="back">{{ t('marketing.moduleActivity.back') }}</NButton>
      </div>
      <NCard
        size="small"
        :title="
          t(
            ended(detail.data.value)
              ? 'marketing.moduleActivity.announcement'
              : 'marketing.moduleActivity.rules'
          )
        "
        class="nw-rise"
      >
        <div class="review__head">
          <b>{{ detail.data.value.name }}</b>
          <span class="review__meta">{{
            t('marketing.moduleActivity.period', {
              from: formatDate(detail.data.value.beginAt),
              to: formatDate(detail.data.value.endAt)
            })
          }}</span>
          <NTag v-if="signClosed" size="small" :bordered="false">{{
            t('marketing.moduleActivity.signClosed')
          }}</NTag>
        </div>
        <p class="review__text">{{ detail.data.value.description }}</p>
      </NCard>
      <ReviewModuleBlock
        v-for="m in detail.data.value.modules"
        :key="m.id"
        ref="blocks"
        :activity-id="detail.data.value.id"
        :module="m"
        :closed="signClosed"
        @join="(item) => (joinTarget = { activityId: detailId ?? '', moduleId: m.id, item })"
      />
    </template>
    <template v-else-if="list.data.value">
      <div class="review__pager">
        <NButton size="small" :disabled="page <= 1" @click="turn(-1)">{{
          t('marketing.moduleActivity.prev')
        }}</NButton>
        <NButton size="small" :disabled="page >= pageCount" @click="turn(1)">{{
          t('marketing.moduleActivity.next')
        }}</NButton>
      </div>
      <h3 class="review__title">{{ t('marketing.tabs.moduleActivity') }}</h3>
      <NCard v-if="!list.data.value.items.length">
        <EmptyState :title="t('marketing.moduleActivity.none')" />
      </NCard>
      <button
        v-for="(a, i) in list.data.value.items"
        :key="a.id"
        type="button"
        class="review__card nw-pressable nw-rise"
        :style="{ '--i': i }"
        @click="open(a)"
      >
        <span v-if="isNew(a)" class="review__new">{{ t('marketing.moduleActivity.new') }}</span>
        <div class="review__head">
          <b>{{ a.name }}</b>
          <span class="review__meta">{{
            `${formatDate(a.beginAt)} - ${formatDate(a.endAt)}`
          }}</span>
          <NTag v-if="a.outerLink" size="tiny" :bordered="false" type="info">{{
            t('marketing.moduleActivity.external')
          }}</NTag>
          <NButton
            class="review__state"
            size="small"
            :type="ended(a) ? 'default' : 'primary'"
            :disabled="ended(a)"
            tabindex="-1"
            >{{
              t(ended(a) ? 'marketing.moduleActivity.ended' : 'marketing.moduleActivity.join')
            }}</NButton
          >
        </div>
        <div class="review__body">
          <div class="review__banner">
            <img v-if="a.bannerUrl" :src="a.bannerUrl" alt="" loading="lazy" />
          </div>
          <p class="review__text review__text--clamp">{{ a.instruction }}</p>
        </div>
      </button>
      <NPagination
        v-model:page="page"
        :page-size="10"
        :item-count="list.data.value.total"
        show-quick-jumper
        :prefix="
          ({ itemCount }: { itemCount?: number }) =>
            t('marketing.common.total', { n: itemCount ?? 0 })
        "
        class="review__pages"
        @update:page="list.load()"
      />
    </template>
    <ReviewJoinDialog :target="joinTarget" @close="joinTarget = null" @done="done" />
  </div>
</template>

<style scoped>
.review {
  display: grid;
  gap: var(--nw-sp-3);
}

.review__pager {
  display: flex;
  justify-content: space-between;
}

.review__card {
  position: relative;
  display: grid;
  gap: var(--nw-sp-3);
  padding: var(--nw-sp-4);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-lg);
  background: var(--nw-bg-raised);
  color: var(--nw-text);
  text-align: left;
  font: inherit;
  cursor: pointer;
}

.review__card:hover {
  border-color: var(--nw-border-strong);
}

.review__new {
  position: absolute;
  top: -1px;
  left: -1px;
  padding: 2px 8px;
  border-radius: var(--nw-radius-lg) 0 var(--nw-radius-md) 0;
  background: var(--nw-warning);
  color: var(--nw-on-primary);
  font-size: var(--nw-fs-xs);
  font-weight: 700;
}

.review__head {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-3);
  font-size: var(--nw-fs-md);
}

.review__state {
  margin-left: auto;
  pointer-events: none;
}

.review__meta {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.review__body {
  display: grid;
  grid-template-columns: minmax(0, 7fr) minmax(0, 4fr);
  gap: var(--nw-sp-3);
}

/* 原站头图为 700×200 */
.review__banner {
  aspect-ratio: 7 / 2;
  overflow: hidden;
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-strong);
}

.review__banner img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform var(--nw-dur-slow) var(--nw-ease-out);
}

.review__card:hover .review__banner img {
  transform: scale(1.02);
}

.review__sub {
  display: block;
  margin-top: var(--nw-sp-3);
}

.review__text {
  margin: var(--nw-sp-1) 0 0;
  white-space: pre-wrap;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.review__body .review__text {
  margin: 0;
  padding: var(--nw-sp-3);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-panel);
}

.review__text--clamp {
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 7;
  -webkit-box-orient: vertical;
}

.review__pages {
  justify-self: end;
}
</style>
