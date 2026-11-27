<script setup lang="ts">
/** 对比区：已选资源的色块列表（点色块突出该系列、× 移除）与 Top10、每日汇总、添加按钮。 */
import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'
import { Plus, X } from 'lucide-vue-next'

interface ChipItem {
  readonly id: string
  readonly name: string
  readonly tone: string
}

// 布尔属性不传时 Vue 会当作 false，所以“可以添加”要显式给默认值
withDefaults(
  defineProps<{
    items: readonly ChipItem[]
    focus: string | null
    label: string
    addLabel: string
    canAdd?: boolean
    showTop?: boolean
    showDaily?: boolean
    dailyActive?: boolean
  }>(),
  { canAdd: true }
)
const emit = defineEmits<{
  top: []
  daily: []
  add: []
  remove: [id: string]
  focus: [id: string]
}>()
const { t } = useI18n()
</script>

<template>
  <div class="bar">
    <span class="bar__label">{{ label }}</span>
    <NButton v-if="showTop" size="small" secondary @click="emit('top')">{{
      t('analytics.compare.top')
    }}</NButton>
    <NButton
      v-if="showDaily"
      size="small"
      :type="dailyActive ? 'primary' : 'default'"
      secondary
      @click="emit('daily')"
      >{{ t('analytics.compare.daily') }}</NButton
    >
    <TransitionGroup name="nw-fade" tag="div" class="bar__chips">
      <span
        v-for="item in items"
        :key="item.id"
        class="chip"
        :class="{ 'is-dim': focus !== null && focus !== item.id, 'is-focus': focus === item.id }"
      >
        <button
          type="button"
          class="chip__swatch nw-pressable"
          :style="{ background: `var(--nw-${item.tone})` }"
          :aria-label="item.name || item.id"
          @click="emit('focus', item.id)"
        />
        <span class="chip__name" :title="item.name || item.id">{{ item.name || item.id }}</span>
        <button
          type="button"
          class="chip__remove"
          :aria-label="t('analytics.compare.remove')"
          @click="emit('remove', item.id)"
        >
          <X :size="12" />
        </button>
      </span>
    </TransitionGroup>
    <NButton v-if="canAdd" size="small" dashed @click="emit('add')">
      <template #icon><Plus :size="14" /></template>
      {{ addLabel }}
    </NButton>
  </div>
</template>

<style scoped>
.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2);
}

.bar__label {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.bar__chips {
  display: contents;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 220px;
  height: var(--nw-h-sm);
  padding: 0 var(--nw-sp-1) 0 var(--nw-sp-2);
  border: 1px solid var(--nw-border-strong);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-raised);
  font-size: var(--nw-fs-sm);
  transition:
    opacity var(--nw-dur) var(--nw-ease),
    border-color var(--nw-dur) var(--nw-ease);
}

.chip.is-dim {
  opacity: 0.45;
}

.chip.is-focus {
  border-color: var(--nw-primary);
}

.chip__swatch {
  flex: none;
  width: 12px;
  height: 12px;
  padding: 0;
  border: 0;
  border-radius: 3px;
  cursor: pointer;
}

.chip__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chip__remove {
  display: inline-flex;
  padding: 2px;
  border: 0;
  border-radius: var(--nw-radius-sm);
  background: none;
  color: var(--nw-text-3);
  cursor: pointer;
  transition:
    color var(--nw-dur) var(--nw-ease),
    background-color var(--nw-dur) var(--nw-ease);
}

.chip__remove:hover {
  color: var(--nw-text);
  background: var(--nw-bg-strong);
}
</style>
