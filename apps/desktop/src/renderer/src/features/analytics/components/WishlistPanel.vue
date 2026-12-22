<script setup lang="ts">
/** 愿望单：进入或红点亮起时清除红点（只上报一次，失败不提示），图表与明细由 ComparePanel 承担。 */
import { isOk } from '@workbench/shared'
import { computed, watch } from 'vue'
import { wishlistSource } from '../composables/chart-source'
import { useDayColumns } from '../composables/day-columns'
import { analyticsApi } from '../analytics-api'
import ComparePanel from './ComparePanel.vue'

const props = defineProps<{ badge: boolean }>()
const emit = defineEmits<{ seen: [] }>()
const columns = useDayColumns()
const source = wishlistSource()
const tableColumns = computed(() => columns.wishlist())
let reporting = false

watch(
  () => props.badge,
  async (hasBadge) => {
    if (!hasBadge || reporting) return
    reporting = true
    try {
      const result = await analyticsApi.wishlistSeen()
      if (isOk(result)) emit('seen')
    } finally {
      reporting = false
    }
  },
  { immediate: true }
)
</script>

<template>
  <ComparePanel :source="source" :columns="tableColumns" />
</template>
