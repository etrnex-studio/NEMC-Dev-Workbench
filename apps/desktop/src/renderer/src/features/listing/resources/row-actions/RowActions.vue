<script setup lang="ts">
/** 行内操作：主动作平铺，次要动作收进“更多”；带提示的按钮后面显示提示图标。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NDropdown, NTooltip } from 'naive-ui'
import { ChevronDown, Info } from 'lucide-vue-next'
import type { RowButton } from './row-button'

const props = defineProps<{ buttons: readonly RowButton[] }>()
const { t } = useI18n()

const primary = computed(() => props.buttons.filter((b) => b.primary))
const options = computed(() =>
  props.buttons
    .filter((b) => !b.primary)
    .map((b) => ({ key: b.key, label: b.label, disabled: b.disabled ?? false }))
)

function select(key: string | number): void {
  props.buttons.find((b) => b.key === key)?.run()
}
</script>

<template>
  <div class="row-actions">
    <span v-for="button in primary" :key="button.key" class="row-actions__item">
      <NButton size="tiny" :disabled="button.disabled" @click="button.run()">{{
        button.label
      }}</NButton>
      <NTooltip v-if="button.tip">
        <template #trigger><Info :size="14" class="row-actions__tip" /></template>
        {{ button.tip }}
      </NTooltip>
    </span>
    <NDropdown v-if="options.length" trigger="click" :options="options" @select="select">
      <NButton size="tiny" quaternary
        >{{ t('resources.common.more') }}<ChevronDown :size="12"
      /></NButton>
    </NDropdown>
    <!-- 没有更多操作时保留置灰的按钮，各行对齐 -->
    <NButton v-else size="tiny" quaternary disabled
      >{{ t('resources.common.more') }}<ChevronDown :size="12"
    /></NButton>
  </div>
</template>

<style scoped>
.row-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-1);
}

.row-actions__item {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.row-actions__tip {
  color: var(--nw-text-3);
  cursor: help;
}
</style>
