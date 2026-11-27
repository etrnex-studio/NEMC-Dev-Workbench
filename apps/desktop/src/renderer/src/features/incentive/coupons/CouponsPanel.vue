<script setup lang="ts">
/** 作品推广券：说明、我的推广券与使用记录两个分段；没有券也没有记录时只显示获取说明。 */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCard, NTab, NTabs } from 'naive-ui'
import EmptyState from '../../../components/base/EmptyState.vue'
import { useLoader } from '../../../composables/use-request'
import { incentiveApi } from '../incentive-api'
import CouponGrid from './CouponGrid.vue'
import UsageTable from './UsageTable.vue'
import UseCouponDialog from './UseCouponDialog.vue'

const { t } = useI18n()
const overview = useLoader(() => incentiveApi.couponOverview())
const view = ref<'mine' | 'records'>('mine')
const using = ref(false)
const grid = ref<InstanceType<typeof CouponGrid> | null>(null)
const usages = ref<InstanceType<typeof UsageTable> | null>(null)

function refresh(): void {
  void overview.load()
  void grid.value?.reload()
  void usages.value?.reload()
}

function done(): void {
  using.value = false
  refresh()
}

void overview.load()
</script>

<template>
  <div v-if="overview.data.value" class="coupons">
    <NCard
      v-if="overview.data.value.couponCount === 0 && overview.data.value.recordCount === 0"
      class="nw-rise"
    >
      <EmptyState :title="t('incentive.coupons.emptyTitle')" />
    </NCard>
    <template v-else>
      <NTabs v-model:value="view" type="segment" size="small" class="coupons__switch">
        <NTab
          name="mine"
          :tab="t('incentive.coupons.mine', { n: overview.data.value.couponCount })"
        />
        <NTab
          name="records"
          :tab="t('incentive.coupons.records', { n: overview.data.value.usingCount })"
        />
      </NTabs>
      <Transition name="nw-page" mode="out-in">
        <CouponGrid v-if="view === 'mine'" ref="grid" key="mine" @use="using = true" />
        <UsageTable v-else ref="usages" key="records" />
      </Transition>
    </template>
    <UseCouponDialog :show="using" @close="done" @done="done" />
  </div>
</template>

<style scoped>
.coupons {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--nw-sp-3);
}

.coupons__switch {
  max-width: 420px;
}
</style>
