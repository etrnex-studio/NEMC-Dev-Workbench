<script setup lang="ts">
/** 线程：各线程的调用次数与总耗时；点一行切到这个线程的调用树。 */
import { computed, h } from 'vue'
import { useI18n } from 'vue-i18n'
import { NDataTable, type DataTableColumns } from 'naive-ui'
import type { PerfThread } from '../../../../../../shared/dto/logs'
import { formatCount, percentOf } from '../../perf/perf-format'
import PerfBar from './PerfBar.vue'

const props = defineProps<{ threads: readonly PerfThread[] }>()
const emit = defineEmits<{ pick: [id: string] }>()
const { t } = useI18n()

const whole = computed(() => props.threads.reduce((n, x) => n + x.total, 0))
const columns = computed<DataTableColumns<PerfThread>>(() => [
  { key: 'name', title: t('logs.perf.cols.thread'), minWidth: 200, ellipsis: { tooltip: true } },
  {
    key: 'calls',
    title: t('logs.perf.cols.calls'),
    width: 120,
    align: 'right',
    sorter: (a, b) => a.calls - b.calls,
    render: (x) => formatCount(x.calls)
  },
  {
    key: 'total',
    title: t('logs.perf.cols.total'),
    width: 240,
    sorter: (a, b) => a.total - b.total,
    defaultSortOrder: 'descend',
    render: (x) => h(PerfBar, { ns: x.total, percent: percentOf(x.total, whole.value) })
  }
])
const rowProps = (x: PerfThread) => ({
  class: 'threads__row',
  onClick: () => {
    if (typeof window !== 'undefined' && window.getSelection()?.toString().trim()) return
    emit('pick', x.id)
  }
})
</script>

<template>
  <NDataTable
    class="threads"
    size="small"
    flex-height
    :columns="columns"
    :data="[...threads]"
    :row-key="(x: PerfThread) => x.id"
    :row-props="rowProps"
  />
</template>

<style scoped>
.threads {
  height: 100%;
  font-variant-numeric: tabular-nums;
}

.threads :deep(.threads__row) {
  cursor: pointer;
}
</style>
