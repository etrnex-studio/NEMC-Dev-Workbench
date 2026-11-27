<script setup lang="ts">
/** 热点：各函数区段的耗时，默认按自身耗时从高到低；可按函数名或源文件筛选，各列可排序。 */
import { computed, h, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NDataTable, NInput, type DataTableColumns } from 'naive-ui'
import type { PerfZone } from '../../../../../../shared/dto/logs'
import { formatCount, formatNs, locationOf, percentOf } from '../../perf/perf-format'
import PerfBar from './PerfBar.vue'

const props = defineProps<{ zones: readonly PerfZone[] }>()
const { t } = useI18n()
const keyword = ref('')

/** 各区段自身耗时之和，即采集到的全部耗时。 */
const whole = computed(() => props.zones.reduce((n, z) => n + z.self, 0))
const rows = computed(() => {
  const k = keyword.value.trim().toLowerCase()
  if (!k) return [...props.zones]
  return props.zones.filter(
    (z) => z.name.toLowerCase().includes(k) || z.file.toLowerCase().includes(k)
  )
})

type TimeKey = 'total' | 'mean' | 'max'
const timeColumn = (key: TimeKey) => ({
  key,
  title: t(`logs.perf.cols.${key}`),
  width: 100,
  align: 'right' as const,
  sorter: (a: PerfZone, b: PerfZone) => a[key] - b[key],
  render: (z: PerfZone) => formatNs(z[key])
})

const columns = computed<DataTableColumns<PerfZone>>(() => [
  { key: 'name', title: t('logs.perf.cols.name'), minWidth: 200, ellipsis: { tooltip: true } },
  {
    key: 'file',
    title: t('logs.perf.cols.location'),
    width: 170,
    ellipsis: { tooltip: true },
    render: (z) => locationOf(z.file, z.line)
  },
  { key: 'thread', title: t('logs.perf.cols.thread'), width: 120, ellipsis: { tooltip: true } },
  {
    key: 'calls',
    title: t('logs.perf.cols.calls'),
    width: 96,
    align: 'right',
    sorter: (a, b) => a.calls - b.calls,
    render: (z) => formatCount(z.calls)
  },
  {
    key: 'self',
    title: t('logs.perf.cols.self'),
    width: 180,
    sorter: (a, b) => a.self - b.self,
    defaultSortOrder: 'descend',
    render: (z) => h(PerfBar, { ns: z.self, percent: percentOf(z.self, whole.value) })
  },
  timeColumn('total'),
  timeColumn('mean'),
  timeColumn('max')
])
</script>

<template>
  <div class="hotspots">
    <NInput v-model:value="keyword" size="small" clearable :placeholder="t('logs.perf.search')" />
    <NDataTable
      class="hotspots__table"
      size="small"
      virtual-scroll
      flex-height
      :columns="columns"
      :data="rows"
      :row-key="(z: PerfZone) => z.id"
    />
  </div>
</template>

<style scoped>
.hotspots {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: var(--nw-sp-2);
  height: 100%;
}

.hotspots__table {
  height: 100%;
  font-variant-numeric: tabular-nums;
}
</style>
