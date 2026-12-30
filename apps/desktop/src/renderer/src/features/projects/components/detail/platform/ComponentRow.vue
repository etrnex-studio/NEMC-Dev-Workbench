<script setup lang="ts">
/** 关联组件的一行：缩略图、名称与 ID、平台状态；右侧放操作或说明（插槽）。 */
import { useI18n } from 'vue-i18n'
import { NTag } from 'naive-ui'
import ItemThumb from '../../../../../components/domain/ItemThumb.vue'
import type { ComponentState } from '../../../composables/use-component-states'
import { STATUS_TONES } from '../../../project-platform'

defineProps<{ state: ComponentState }>()
const { t } = useI18n()
</script>

<template>
  <div class="row">
    <ItemThumb :url="state.iconUrl" :name="state.name" :size="32" />
    <div class="row__main">
      <span class="row__name">{{ state.name }}</span>
      <span class="row__id">{{ state.id }}</span>
    </div>
    <NTag v-if="state.status" size="small" :bordered="false" :type="STATUS_TONES[state.status]">
      {{ t(`listing.status.${state.status}`) }}
    </NTag>
    <span v-else class="row__muted">{{ t('projects.platform.statusUnknown') }}</span>
    <slot />
  </div>
</template>

<style scoped>
.row {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-3);
  min-width: 0;
}

.row__main {
  flex: 1;
  display: grid;
  min-width: 0;
}

.row__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row__id {
  color: var(--nw-text-3);
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-sm);
}

.row :deep(.n-tag),
.row :deep(.n-checkbox) {
  flex: none;
  white-space: nowrap;
}

.row__muted {
  flex: none;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
  white-space: nowrap;
}
</style>
