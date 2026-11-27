<script setup lang="ts">
/** 折扣特卖：当前活动、发现分区、各报名分组。 */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCard, NTag } from 'naive-ui'
import type { ActivityCandidate, DiscountActivityView } from '../../../../../shared/dto/marketing'
import EmptyState from '../../../components/base/EmptyState.vue'
import { useLoader } from '../../../composables/use-request'
import { formatDate, formatDateTimeMin } from '../../../lib/date-format'
import { activitiesApi } from './activities-api'
import DiscountGroupCard from './DiscountGroupCard.vue'
import DiscountJoinDialog from './DiscountJoinDialog.vue'

type Group = DiscountActivityView['groups'][number]
const { t } = useI18n()
const view = useLoader(() => activitiesApi.discount())
const joinTarget = ref<{
  activity: DiscountActivityView
  group: Group
  items: ActivityCandidate[]
} | null>(null)
const groupRefs = ref<InstanceType<typeof DiscountGroupCard>[]>([])

const activity = computed(() => view.data.value?.activity ?? null)
// 截止时间是开区间，与网页端一样减 1 毫秒显示
const applyEnd = computed(() => (activity.value?.applyEndAt ?? 0) - 1)
const closed = computed(() =>
  Boolean(activity.value?.applyEndAt && Date.now() >= activity.value.applyEndAt)
)

function openJoin(group: Group, items: ActivityCandidate[]): void {
  if (activity.value) joinTarget.value = { activity: activity.value, group, items }
}

function done(): void {
  joinTarget.value = null
  groupRefs.value.forEach((g) => void g.reload())
}

onMounted(() => void view.load())
</script>

<template>
  <div v-if="view.data.value" class="discount">
    <NCard v-if="!activity">
      <EmptyState
        :title="t('marketing.discount.none')"
        :description="t('marketing.discount.noneDesc')"
      />
    </NCard>
    <template v-else>
      <NCard size="small">
        <div class="discount__head">
          <b>{{ t('marketing.discount.title', { name: activity.name }) }}</b>
          <NTag size="small" :bordered="false" type="info">{{
            t(`marketing.discount.types.${activity.type}`)
          }}</NTag>
        </div>
        <p class="discount__meta">
          {{
            t('marketing.discount.period', {
              from: formatDate(activity.beginAt),
              to: formatDateTimeMin(activity.endAt === null ? null : activity.endAt - 1)
            })
          }}
        </p>
        <p class="discount__meta">
          {{ t('marketing.discount.deadline', { at: formatDateTimeMin(applyEnd) }) }}
          <NTag v-if="closed" size="tiny" :bordered="false">{{
            t('marketing.discount.expired')
          }}</NTag>
        </p>
        <p v-if="activity.instruction" class="discount__text">{{ activity.instruction }}</p>
        <template v-if="activity.partitions.length">
          <b class="discount__sub">{{ t('marketing.discount.partitions') }}</b>
          <div v-for="p in activity.partitions" :key="p.id" class="discount__partition">
            <span>{{ p.name }}</span>
            <p class="discount__text">{{ p.rule }}</p>
          </div>
        </template>
      </NCard>
      <DiscountGroupCard
        v-for="g in activity.groups"
        :key="g.moduleId"
        ref="groupRefs"
        :activity="activity"
        :group="g"
        :item-types="view.data.value.itemTypes"
        :closed="closed"
        @join="(items) => openJoin(g, items)"
      />
    </template>
    <DiscountJoinDialog :target="joinTarget" @close="joinTarget = null" @done="done" />
  </div>
</template>

<style scoped>
.discount {
  display: grid;
  gap: var(--nw-sp-3);
}

.discount__head {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  font-size: var(--nw-fs-md);
}

.discount__meta {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  margin: var(--nw-sp-1) 0 0;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.discount__text {
  margin: var(--nw-sp-2) 0 0;
  white-space: pre-wrap;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.discount__sub {
  display: block;
  margin-top: var(--nw-sp-3);
}

.discount__partition span {
  font-weight: 600;
  color: var(--nw-text-2);
}
</style>
