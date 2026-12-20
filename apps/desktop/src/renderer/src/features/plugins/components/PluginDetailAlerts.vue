<script setup lang="ts">
/** 插件详情状态提示区：统一展示不兼容阻断、熔断故障与环境版本软告警。 */
import { useI18n } from 'vue-i18n'
import { NAlert } from 'naive-ui'
import type { PluginDetail } from '../../../../../shared/dto/plugins'

defineProps<{
  detail: PluginDetail
}>()

const { t } = useI18n()
</script>

<template>
  <div
    v-if="detail.state === 'incompatible' || detail.state === 'faulted' || detail.faultReason"
    class="detail-alert-wrap"
  >
    <NAlert
      type="error"
      :title="
        detail.state === 'incompatible'
          ? t('plugins.detail.incompatibleTitle')
          : t('plugins.detail.faultTitle')
      "
    >
      {{ detail.faultReason || t('plugins.detail.faultFallback') }}
    </NAlert>
  </div>

  <div
    v-if="detail.state !== 'incompatible' && (detail.compatibilityWarnings?.length ?? 0) > 0"
    class="detail-alert-wrap"
  >
    <NAlert type="warning" :title="t('plugins.detail.compatWarningsTitle')">
      <div class="detail-warnings">
        <div v-for="warn in detail.compatibilityWarnings" :key="warn">{{ warn }}</div>
      </div>
    </NAlert>
  </div>
</template>

<style scoped>
.detail-alert-wrap {
  padding: 0 var(--nw-sp-5) var(--nw-sp-3);
}

.detail-warnings {
  display: grid;
  gap: 2px;
}
</style>
