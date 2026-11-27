<script setup lang="ts">
/** 推广券使用记录：只展示 60 天内；已有效果数据的记录可以查看推广效果。 */
import { computed, h, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NDataTable, NTag, type DataTableColumns } from 'naive-ui'
import type { CouponUsagePage } from '../../../../../shared/dto/incentive'
import { tableScrollX } from '../../../components/base/table-width'
import { useLoader } from '../../../composables/use-request'
import { formatDate } from '../../../lib/date-format'
import { incentiveApi } from '../incentive-api'
import CouponEffectDialog from './CouponEffectDialog.vue'
import { PERIOD_TAIL, usageStatus, type UsageStatus } from './coupon-rules'

type Usage = CouponUsagePage['items'][number]

const { t } = useI18n()
const page = ref(1)
const pageSize = ref(10)
const effectId = ref<string | null>(null)
const rows = useLoader(() => incentiveApi.usages((page.value - 1) * pageSize.value, pageSize.value))

const STATUS_TYPE: Readonly<Record<UsageStatus, 'default' | 'info' | 'success' | 'warning'>> = {
  waiting: 'default',
  exposing: 'success',
  pending: 'warning',
  done: 'info'
}

const period = (start: number | null): string =>
  start === null ? '-' : `${formatDate(start)} ~ ${formatDate(start + PERIOD_TAIL)}`

const columns = computed<DataTableColumns<Usage>>(() => [
  { title: t('incentive.coupons.columns.task'), key: 'id', minWidth: 120 },
  { title: t('incentive.coupons.columns.item'), key: 'itemName', minWidth: 160 },
  {
    title: t('incentive.coupons.columns.period'),
    key: 'startAt',
    minWidth: 200,
    render: (r) => period(r.startAt)
  },
  {
    title: t('incentive.coupons.columns.status'),
    key: 'status',
    minWidth: 130,
    render: (r) => {
      const s = usageStatus(r.startAt, r.hasData, Date.now())
      return h(NTag, { size: 'small', bordered: false, type: STATUS_TYPE[s] }, () =>
        t(`incentive.coupons.usage.${s}`)
      )
    }
  },
  {
    title: t('incentive.coupons.columns.actions'),
    key: 'actions',
    width: 120,
    render: (r) =>
      r.hasData
        ? h(NButton, { size: 'tiny', onClick: () => (effectId.value = r.id) }, () =>
            t('incentive.coupons.detail')
          )
        : null
  }
])

const pagination = computed(() => ({
  page: page.value,
  pageSize: pageSize.value,
  pageSizes: [10, 20, 50],
  showSizePicker: true,
  showQuickJumper: true,
  itemCount: rows.data.value?.total ?? 0,
  prefix: ({ itemCount }: { itemCount?: number }) => t('incentive.total', { n: itemCount ?? 0 }),
  onUpdatePage: (p: number) => {
    page.value = p
    void rows.load()
  },
  onUpdatePageSize: (size: number) => {
    pageSize.value = size
    page.value = 1
    void rows.load()
  }
}))

defineExpose({ reload: () => rows.load() })
void rows.load()
</script>

<template>
  <NCard size="small">
    <p class="note">{{ t('incentive.coupons.recordsNote') }}</p>
    <NDataTable
      remote
      :columns="columns"
      :data="[...(rows.data.value?.items ?? [])]"
      :loading="rows.loading.value"
      :pagination="pagination"
      :row-key="(r: Usage) => r.id"
      :scroll-x="tableScrollX(columns)"
    />
    <CouponEffectDialog :id="effectId" @close="effectId = null" />
  </NCard>
</template>

<style scoped>
.note {
  margin: 0 0 var(--nw-sp-3);
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}
</style>
