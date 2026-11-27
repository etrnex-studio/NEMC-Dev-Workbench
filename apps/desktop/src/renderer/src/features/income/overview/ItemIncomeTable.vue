<script setup lang="ts">
/** 收益查看 › 模组或联机大厅商品（手机版）：搜索、服务端排序与分页，“查看收益”进入收益统计。 */
import { computed, h, onMounted, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NDataTable, NInput, type DataTableColumns } from 'naive-ui'
import { Search } from 'lucide-vue-next'
import type { IncomeItemRow, IncomeTargetKind } from '../../../../../shared/dto/income'
import { formatDateTimeSec } from '../../../lib/date-format'
import { incomeApi } from '../income-api'
import { useRemoteTable } from './use-remote-table'
import { tableScrollX } from '../../../components/base/table-width'

const props = defineProps<{ kind: IncomeTargetKind }>()
const emit = defineEmits<{ view: [row: IncomeItemRow] }>()
const { t } = useI18n()

const form = reactive({ itemId: '', itemName: '', keyword: '' })
const filters = () =>
  props.kind === 'lobby'
    ? { keyword: form.keyword }
    : { itemId: form.itemId, itemName: form.itemName }
const table = useRemoteTable(
  (query) => incomeApi.items(props.kind, { ...query, ...filters() }),
  'itemId'
)

function reset(): void {
  Object.assign(form, { itemId: '', itemName: '', keyword: '' })
  table.search()
}

const columns = computed<DataTableColumns<IncomeItemRow>>(() => [
  {
    title: t('income.list.itemId'),
    key: 'itemId',
    minWidth: 160,
    sorter: true,
    sortOrder: table.sortOrderOf('itemId')
  },
  {
    title: t('income.list.itemName'),
    key: 'itemName',
    minWidth: 180,
    ellipsis: { tooltip: true },
    sorter: true,
    sortOrder: table.sortOrderOf('itemName')
  },
  {
    title: t('income.list.createdAt'),
    key: 'createdAt',
    minWidth: 170,
    sorter: true,
    sortOrder: table.sortOrderOf('createdAt'),
    render: (r) => formatDateTimeSec(r.createdAt)
  },
  {
    title: '',
    key: 'actions',
    width: 120,
    align: 'center',
    render: (r) =>
      h(
        NButton,
        { size: 'small', secondary: true, type: 'primary', onClick: () => emit('view', r) },
        () => t('income.list.viewIncome')
      )
  }
])

onMounted(() => void table.rows.load())
</script>

<template>
  <div class="list">
    <form class="list__search" @submit.prevent="table.search()">
      <template v-if="kind === 'lobby'">
        <label>{{ t('income.list.keyword') }}</label>
        <NInput
          v-model:value="form.keyword"
          size="small"
          clearable
          :placeholder="t('income.list.keywordPlaceholder')"
        />
      </template>
      <template v-else>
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
      </template>
      <NButton size="small" type="primary" attr-type="submit">
        <template #icon><Search :size="14" /></template>
        {{ t('income.common.search') }}
      </NButton>
      <NButton size="small" @click="reset">{{ t('income.common.reset') }}</NButton>
    </form>
    <NDataTable
      remote
      :columns="columns"
      :scroll-x="tableScrollX(columns)"
      :data="[...(table.rows.data.value?.items ?? [])]"
      :loading="table.rows.loading.value"
      :row-key="(r: IncomeItemRow) => r.itemId"
      :pagination="table.pagination.value"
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
