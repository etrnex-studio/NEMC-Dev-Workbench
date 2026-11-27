<script setup lang="ts">
/** 数据跟踪：各类别的数据源与明细列，图表与对比由 ComparePanel 承担。 */
import { computed } from 'vue'
import type { AnalyticsTab } from '../../../../../shared/dto/analytics'
import { trackSource } from '../composables/chart-source'
import { useDayColumns } from '../composables/day-columns'
import ComparePanel from './ComparePanel.vue'

const props = defineProps<{ tab: AnalyticsTab }>()
const columns = useDayColumns()
const source = computed(() => trackSource(props.tab))
const tableColumns = computed(() => columns.track[props.tab]())
</script>

<template>
  <ComparePanel :source="source" :columns="tableColumns" />
</template>
