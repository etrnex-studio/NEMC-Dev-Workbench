<script setup lang="ts">
/** 平台状态标签：各页的状态文案不同，没有文案的状态（网页端显示为空）不显示标签。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NTag } from 'naive-ui'
import type { ResourceStatus } from '../../../../../shared/dto/resources'

const props = defineProps<{ status: ResourceStatus; set: 'combo' | 'item' | 'goods' | 'persona' }>()
const { t, te } = useI18n()

const TYPE: Partial<Record<ResourceStatus, 'success' | 'error' | 'info' | 'warning'>> = {
  online: 'success',
  accept: 'success',
  reject: 'error',
  reviewing: 'info',
  appoint_online: 'warning'
}
// 商品状态沿用资源状态文案，两种打包与上架处理中都显示为“系统处理中”
const GOODS_ALIAS: Partial<Record<ResourceStatus, ResourceStatus>> = {
  self_test_prepare: 'preparing',
  online_preparing: 'preparing'
}
const key = computed(() =>
  props.set === 'goods'
    ? `resources.status.item.${GOODS_ALIAS[props.status] ?? props.status}`
    : `resources.status.${props.set}.${props.status}`
)
</script>

<template>
  <NTag v-if="te(key)" size="small" :bordered="false" :type="TYPE[status] ?? 'default'">{{
    t(key)
  }}</NTag>
</template>
