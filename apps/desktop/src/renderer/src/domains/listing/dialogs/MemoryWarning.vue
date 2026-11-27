<script setup lang="ts">
/** 上架弹窗中的性能提示：峰值内存超出推荐范围时显示，附处罚细则链接（components.md §4.3.5）。 */
import { useI18n } from 'vue-i18n'
import { NAlert, NButton } from 'naive-ui'
import { listingApi } from '../listing-api'
import { GUIDE_LINKS } from '../listing-format'

defineProps<{ size: number }>()
const { t, tm } = useI18n()
const lines = () => tm('listing.dialogs.memory.lines') as unknown[]
</script>

<template>
  <NAlert type="warning" :show-icon="true" class="memory">
    <b>{{ t('listing.dialogs.memory.head', { size }) }}</b>
    <p v-for="(_, i) in lines()" :key="i">{{ t(`listing.dialogs.memory.lines.${i}`) }}</p>
    <p>
      {{ t('listing.dialogs.memory.ref')
      }}<NButton
        text
        type="primary"
        size="small"
        @click="listingApi.openExternal(GUIDE_LINKS.memory)"
        >{{ t('listing.dialogs.memory.link') }}</NButton
      >
    </p>
  </NAlert>
</template>

<style scoped>
.memory p {
  margin: 2px 0 0;
}
</style>
