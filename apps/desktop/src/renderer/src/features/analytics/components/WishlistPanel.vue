<script setup lang="ts">
/** 愿望单：进入后清除红点（只上报一次，失败不提示），图表与明细由 ComparePanel 承担。 */
import { isOk } from '@workbench/shared'
import { computed, onMounted } from 'vue'
import { wishlistSource } from '../composables/chart-source'
import { useDayColumns } from '../composables/day-columns'
import { analyticsApi } from '../analytics-api'
import ComparePanel from './ComparePanel.vue'

const props = defineProps<{ badge: boolean }>()
const emit = defineEmits<{ seen: [] }>()
const columns = useDayColumns()
const source = wishlistSource()
const tableColumns = computed(() => columns.wishlist())

onMounted(async () => {
  if (!props.badge) return
  const result = await analyticsApi.wishlistSeen()
  if (isOk(result)) emit('seen')
})
</script>

<template>
  <ComparePanel :source="source" :columns="tableColumns" />
</template>
