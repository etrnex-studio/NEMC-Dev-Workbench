<script setup lang="ts">
/** 颜色选择：网页端编辑器的色板，第一格为默认（清除颜色）。 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NPopover, NTooltip } from 'naive-ui'
import { Ban } from 'lucide-vue-next'
import { RICH_PALETTE } from '../../../theme/tokens'

const props = defineProps<{ label: string; value: string | null }>()
const emit = defineEmits<{ pick: [value: string | false] }>()
const { t } = useI18n()
const open = ref(false)
const current = computed(() => props.value ?? '')

function pick(value: string | false): void {
  open.value = false
  emit('pick', value)
}
</script>

<template>
  <NPopover v-model:show="open" trigger="click" placement="bottom-start" :show-arrow="false">
    <template #trigger>
      <NButton size="tiny" quaternary :aria-label="label" @mousedown.prevent>
        <template #icon><slot /></template>
        <span class="swatch-bar" :style="{ background: current || 'currentColor' }" />
      </NButton>
    </template>
    <div class="swatches" :aria-label="label">
      <NTooltip :delay="400">
        <template #trigger>
          <button
            type="button"
            class="swatches__item is-default"
            @mousedown.prevent
            @click="pick(false)"
          >
            <Ban :size="12" />
          </button>
        </template>
        {{ t('rich.defaultColor') }}
      </NTooltip>
      <button
        v-for="color in RICH_PALETTE"
        :key="color"
        type="button"
        class="swatches__item"
        :class="{ 'is-active': color === current }"
        :style="{ background: color }"
        :title="color"
        @mousedown.prevent
        @click="pick(color)"
      />
    </div>
  </NPopover>
</template>

<style scoped>
.swatch-bar {
  width: 10px;
  height: 3px;
  margin-left: 2px;
  border-radius: 1px;
}

.swatches {
  display: grid;
  grid-template-columns: repeat(7, 20px);
  gap: 4px;
}

.swatches__item {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 1px solid var(--nw-border-control);
  border-radius: var(--nw-radius-sm);
  color: var(--nw-text-2);
  cursor: pointer;
  transition: transform var(--nw-dur-fast) var(--nw-ease);
}

.swatches__item:hover {
  transform: scale(1.12);
}

.swatches__item.is-active {
  outline: 2px solid var(--nw-primary);
  outline-offset: 1px;
}

.swatches__item.is-default {
  background: var(--nw-bg-raised);
}
</style>
