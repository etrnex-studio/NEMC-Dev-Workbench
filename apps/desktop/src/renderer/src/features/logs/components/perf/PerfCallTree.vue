<script setup lang="ts">
/** 调用树：一个线程自上而下的调用关系；默认沿热路径（每层耗时最多的子节点）展开。 */
import { computed, h, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NDataTable, type DataTableColumns } from 'naive-ui'
import type { PerfNode } from '../../../../../../shared/dto/logs'
import { formatCount, formatNs, hotPath, locationOf, percentOf } from '../../perf/perf-format'
import PerfBar from './PerfBar.vue'

const props = defineProps<{ roots: readonly PerfNode[] }>()
const { t } = useI18n()
const HOT_DEPTH = 12

interface Row {
  readonly key: string
  readonly node: PerfNode
  readonly children?: Row[]
}

/** 表格的树形数据；没有子节点时不带 children，避免显示展开箭头。 */
const tree = computed(() => {
  const keys = new Map<PerfNode, string>()
  let next = 0
  const rowsOf = (nodes: readonly PerfNode[]): Row[] =>
    nodes.map((node) => {
      const key = String((next += 1))
      keys.set(node, key)
      return node.children.length > 0
        ? { key, node, children: rowsOf(node.children) }
        : { key, node }
    })
  return { rows: rowsOf(props.roots), keys }
})

const whole = computed(() => props.roots.reduce((n, r) => n + r.total, 0))
const expanded = ref<(string | number)[]>([])
watch(
  tree,
  ({ keys }) => {
    expanded.value = hotPath(props.roots, HOT_DEPTH).flatMap((n) => keys.get(n) ?? [])
  },
  { immediate: true }
)

const numeric = (key: 'self' | 'calls' | 'mean', render: (n: PerfNode) => string) => ({
  key,
  title: t(`logs.perf.cols.${key}`),
  width: 96,
  align: 'right' as const,
  render: (r: Row) => render(r.node)
})

const columns = computed<DataTableColumns<Row>>(() => [
  {
    key: 'name',
    title: t('logs.perf.cols.name'),
    minWidth: 260,
    ellipsis: { tooltip: true },
    render: (r) => r.node.name
  },
  {
    key: 'location',
    title: t('logs.perf.cols.location'),
    width: 160,
    ellipsis: { tooltip: true },
    render: (r) => locationOf(r.node.file, r.node.line)
  },
  {
    key: 'total',
    title: t('logs.perf.cols.total'),
    width: 180,
    render: (r) => h(PerfBar, { ns: r.node.total, percent: percentOf(r.node.total, whole.value) })
  },
  numeric('self', (n) => formatNs(n.self)),
  numeric('calls', (n) => formatCount(n.calls)),
  numeric('mean', (n) => formatNs(n.calls > 0 ? n.total / n.calls : 0))
])
</script>

<template>
  <NDataTable
    v-model:expanded-row-keys="expanded"
    class="calltree"
    size="small"
    virtual-scroll
    flex-height
    :indent="14"
    :columns="columns"
    :data="tree.rows"
    :row-key="(r: Row) => r.key"
  />
</template>

<style scoped>
.calltree {
  height: 100%;
  font-variant-numeric: tabular-nums;
}
</style>
