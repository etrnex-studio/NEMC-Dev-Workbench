<script setup lang="ts">
/** 项目中的包：类型、名称、版本与 UUID。 */
import { useI18n } from 'vue-i18n'
import { NCard } from 'naive-ui'
import type { ProjectPackView } from '../../../../../../shared/dto/projects'
import PackList from '../PackList.vue'

defineProps<{ packs: readonly ProjectPackView[] }>()
const { t } = useI18n()
</script>

<template>
  <NCard size="small" :title="t('projects.detail.packs.title')">
    <PackList v-if="packs.length" :packs="packs" />
    <p v-else class="empty">{{ t('projects.detail.packs.empty') }}</p>
  </NCard>
</template>

<style scoped>
.empty {
  margin: 0;
  color: var(--nw-text-3);
}
</style>
