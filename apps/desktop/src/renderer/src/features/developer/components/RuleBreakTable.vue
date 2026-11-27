<script setup lang="ts">
/** 违规记录：每页 10 条；各列只在本页排序，与网页端一致。 */
import { computed, h, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NDataTable, NTag, useMessage, type DataTableColumns } from 'naive-ui'
import type { RuleBreakView } from '../../../../../shared/dto/developer'
import { useLoader } from '../../../composables/use-request'
import { pad2 } from '../../../lib/date-format'
import { developerApi } from '../developer-api'
import { tableScrollX } from '../../../components/base/table-width'

const props = defineProps<{ appealUrl: string }>()
const { t } = useI18n()
const message = useMessage()
const page = ref(1)
const rows = useLoader(() => developerApi.ruleBreaks((page.value - 1) * 10))

type SortKey = 'date' | 'levelName' | 'description' | 'status'
interface SortState {
  columnKey: SortKey
  order: 'ascend' | 'descend' | false
}
const sorter = ref<SortState | null>(null)

const dateValue = (r: RuleBreakView): string =>
  r.date ? `${r.date.year}-${pad2(r.date.month)}-${pad2(r.date.day)}` : r.dateText
const sortValue = (r: RuleBreakView, key: SortKey): string =>
  key === 'date' ? dateValue(r) : r[key]

const items = computed(() => {
  const list = [...(rows.data.value?.items ?? [])]
  const s = sorter.value
  if (!s || !s.order) return list
  const sign = s.order === 'ascend' ? 1 : -1
  return list.sort(
    (a, b) => sign * sortValue(a, s.columnKey).localeCompare(sortValue(b, s.columnKey))
  )
})

function appeal(): void {
  if (props.appealUrl) void developerApi.openExternal(props.appealUrl)
  else message.info(t('developer.credit.appealDemo'))
}

const sortable = (key: SortKey) => ({
  key,
  sorter: true,
  sortOrder: sorter.value?.columnKey === key ? sorter.value.order : false
})

const columns = computed<DataTableColumns<RuleBreakView>>(() => [
  {
    ...sortable('date'),
    title: t('developer.credit.columns.date'),
    width: 150,
    render: (r) =>
      r.date
        ? t('developer.credit.date', { y: r.date.year, m: r.date.month, d: r.date.day })
        : r.dateText
  },
  { ...sortable('levelName'), title: t('developer.credit.columns.level'), width: 120 },
  {
    ...sortable('description'),
    title: t('developer.credit.columns.description'),
    minWidth: 240,
    render: (r) => h('span', { class: 'rule-desc' }, r.description)
  },
  {
    ...sortable('status'),
    title: t('developer.credit.columns.status'),
    width: 110,
    render: (r) =>
      h(
        NTag,
        { size: 'small', bordered: false, type: r.status === 'active' ? 'warning' : 'default' },
        () => t(`developer.credit.recordStatus.${r.status}`)
      )
  },
  {
    title: t('developer.credit.columns.actions'),
    key: 'actions',
    width: 110,
    render: () =>
      h(NButton, { text: true, size: 'small', type: 'primary', onClick: appeal }, () =>
        t('developer.credit.appeal')
      )
  }
])

const pagination = computed(() => ({
  page: page.value,
  pageSize: 10,
  itemCount: rows.data.value?.total ?? 0,
  showQuickJumper: true,
  prefix: ({ itemCount }: { itemCount?: number }) => t('developer.total', { n: itemCount ?? 0 }),
  onUpdatePage: (p: number) => {
    page.value = p
    sorter.value = null
    void rows.load()
  }
}))

onMounted(() => void rows.load())
</script>

<template>
  <NCard
    size="small"
    :title="t('developer.credit.records')"
    class="records nw-rise"
    :style="{ '--i': 2 }"
  >
    <NDataTable
      remote
      :columns="columns"
      :scroll-x="tableScrollX(columns)"
      :data="items"
      :loading="rows.loading.value"
      :row-key="(r: RuleBreakView) => `${r.dateText}-${r.levelName}-${r.description}`"
      :pagination="pagination"
      size="small"
      @update:sorter="(s: SortState | null) => (sorter = s)"
    >
      <template #empty>
        <span class="records__empty">{{ t('developer.credit.empty') }}</span>
      </template>
    </NDataTable>
  </NCard>
</template>

<style scoped>
.records :deep(.rule-desc) {
  white-space: pre-wrap;
}

.records__empty {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}
</style>
