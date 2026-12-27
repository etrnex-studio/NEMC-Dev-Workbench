<script setup lang="ts">
/** 平台状态标签：常规态用语义圆点 + 轻文本，警示/定时态保留浅底标签；无文案的状态不显示。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NTag } from 'naive-ui'
import type { ResourceStatus } from '../../../../../shared/dto/resources'
import StatusDot, { type StatusDotTone } from '../../../components/base/StatusDot.vue'

const props = defineProps<{ status: ResourceStatus; set: 'combo' | 'item' | 'goods' | 'persona' }>()
const { t, te } = useI18n()

const TAG_TYPE: Partial<Record<ResourceStatus, 'error' | 'warning'>> = {
  reject: 'error',
  appoint_online: 'warning'
}
const DOT_TONE: Partial<Record<ResourceStatus, StatusDotTone>> = {
  online: 'success',
  accept: 'success',
  reject: 'error',
  reviewing: 'info',
  appoint_online: 'warning',
  init: 'warning',
  self_test: 'info'
}
// 商品状态沿用资源状态文案，两种打包与上架处理中都显示为“处理中”
const GOODS_ALIAS: Partial<Record<ResourceStatus, ResourceStatus>> = {
  self_test_prepare: 'preparing',
  online_preparing: 'preparing'
}
const key = computed(() =>
  props.set === 'goods'
    ? `resources.status.item.${GOODS_ALIAS[props.status] ?? props.status}`
    : `resources.status.${props.set}.${props.status}`
)
const alertTag = computed(() => TAG_TYPE[props.status] ?? null)
</script>

<template>
  <template v-if="te(key)">
    <NTag v-if="alertTag" size="small" :bordered="false" round :type="alertTag">
      {{ t(key) }}
    </NTag>
    <span v-else class="status-plain">
      <StatusDot :tone="DOT_TONE[status] ?? 'muted'" />
      <span>{{ t(key) }}</span>
    </span>
  </template>
</template>

<style scoped>
.status-plain {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-2);
  white-space: nowrap;
}
</style>
