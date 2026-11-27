<script setup lang="ts">
/** 折扣券活动：当前可参与的活动；提交会影响作品售价且不能撤销，提交前确认折扣、时间与对象。 */
import { onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCard, useDialog } from 'naive-ui'
import type { CouponActivityView } from '../../../../../shared/dto/incentive'
import EmptyState from '../../../components/base/EmptyState.vue'
import { useLoader, useRequest } from '../../../composables/use-request'
import { formatDate } from '../../../lib/date-format'
import CouponActivityCard from './CouponActivityCard.vue'
import { couponActivityApi } from './coupon-activity-api'

const { t } = useI18n()
const dialog = useDialog()
const { run } = useRequest()
const list = useLoader(() => couponActivityApi.list())

const EFFECTS = ['all', 'vip', 'fans'] as const
const target = (a: CouponActivityView): string => {
  const key = EFFECTS.find((e) => e === a.effectType)
  return key ? t(`incentive.couponActivity.effects.${key}`) : a.effectType
}

function submit(a: CouponActivityView, discount: number): void {
  dialog.warning({
    title: t('incentive.couponActivity.confirmTitle'),
    content: t('incentive.couponActivity.confirmContent', {
      name: a.name,
      from: formatDate(a.beginAt),
      to: formatDate(a.endAt),
      discount,
      target: target(a)
    }),
    positiveText: t('incentive.couponActivity.confirm'),
    negativeText: t('incentive.couponActivity.cancel'),
    onPositiveClick: async () => {
      const done = await run(
        () => couponActivityApi.join(a.id, discount),
        t('incentive.couponActivity.success')
      )
      if (done !== undefined) void list.load()
    }
  })
}

onMounted(() => void list.load())
</script>

<template>
  <div v-if="list.data.value" class="coupon-activity">
    <NCard v-if="!list.data.value.length">
      <EmptyState :title="t('incentive.couponActivity.none')" />
    </NCard>
    <CouponActivityCard
      v-for="(a, i) in list.data.value"
      :key="`${a.id}-${a.apply?.status ?? 'none'}`"
      class="nw-rise"
      :style="{ '--i': i }"
      :activity="a"
      @submit="(discount) => submit(a, discount)"
    />
  </div>
</template>

<style scoped>
.coupon-activity {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--nw-sp-3);
}
</style>
