<script setup lang="ts">
/** 收益查看 › 广告（手机版）：八列均可服务端排序；价值与收益为 0 时显示“暂未计算收益”。 */
import { computed, onMounted, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NDataTable, NInput, type DataTableColumns } from 'naive-ui'
import { Search } from 'lucide-vue-next'
import type { AdvIncomeRow, IncomeListSort } from '../../../../../shared/dto/income'
import { formatDateTimeSec } from '../../../lib/date-format'
import { formatCount, formatFine, formatMonth, formatYuan } from '../format'
import { incomeApi } from '../income-api'
import { useRemoteTable } from './use-remote-table'

const { t } = useI18n()
const form = reactive({ itemId: '', itemName: '' })
const table = useRemoteTable((query) => incomeApi.adv({ ...query, ...form }), 'itemId')

function reset(): void {
  Object.assign(form, { itemId: '', itemName: '' })
  table.search()
}

const orUncalculated = (n: number | null, format: (v: number) => string): string =>
  n === null ? t('income.adv.uncalculated') : format(n)

const column = (
  key: IncomeListSort,
  minWidth: number,
  render: (r: AdvIncomeRow) => string
): DataTableColumns<AdvIncomeRow>[number] => ({
  title: t(`income.adv.${key}`),
  key,
  minWidth,
  sorter: true,
  sortOrder: table.sortOrderOf(key),
  render
})

const columns = computed<DataTableColumns<AdvIncomeRow>>(() => [
  column('itemId', 120, (r) => r.itemId),
  column('itemName', 150, (r) => r.itemName),
  column('startedAt', 170, (r) => formatDateTimeSec(r.startedAt)),
  column('month', 90, (r) => formatMonth(r.month)),
  column('watchTimes', 110, (r) => formatCount(r.watchTimes)),
  column('downloadTimes', 120, (r) => formatCount(r.downloadTimes)),
  column('cpmValue', 180, (r) => orUncalculated(r.cpmValue, formatFine)),
  column('income', 130, (r) => orUncalculated(r.income, formatYuan))
])

onMounted(() => void table.rows.load())
</script>

<template>
  <div class="list">
    <form class="list__search" @submit.prevent="table.search()">
      <label>{{ t('income.list.itemId') }}</label>
      <NInput
        v-model:value="form.itemId"
        size="small"
        clearable
        :placeholder="t('income.list.itemIdPlaceholder')"
      />
      <label>{{ t('income.list.itemName') }}</label>
      <NInput
        v-model:value="form.itemName"
        size="small"
        clearable
        :placeholder="t('income.list.itemNamePlaceholder')"
      />
      <NButton size="small" type="primary" attr-type="submit">
        <template #icon><Search :size="14" /></template>
        {{ t('income.common.search') }}
      </NButton>
      <NButton size="small" @click="reset">{{ t('income.common.reset') }}</NButton>
    </form>
    <NDataTable
      remote
      :columns="columns"
      :data="[...(table.rows.data.value?.items ?? [])]"
      :loading="table.rows.loading.value"
      :row-key="(r: AdvIncomeRow) => `${r.itemId}-${r.month}`"
      :pagination="table.pagination.value"
      :scroll-x="1100"
      size="small"
      @update:sorter="table.onSorter"
    />
  </div>
</template>

<style scoped>
.list {
  display: grid;
  gap: var(--nw-sp-3);
}

.list__search {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2);
}

.list__search label {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.list__search :deep(.n-input) {
  width: 180px;
}
</style>
