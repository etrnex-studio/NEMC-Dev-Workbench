<script setup lang="ts">
/** 创建方式选项：在选项卡片上增加不可用状态与角标（例如“规划中”）。 */
import type { Component } from 'vue'
import { NTag } from 'naive-ui'
import OptionCard from '../../../../components/base/OptionCard.vue'

const props = defineProps<{
  icon: Component
  title: string
  description: string
  active: boolean
  disabled: boolean
  badge?: string
}>()
const emit = defineEmits<{ select: [] }>()

function select(): void {
  if (!props.disabled) emit('select')
}
</script>

<template>
  <div class="method" :class="{ 'is-disabled': disabled, 'has-badge': badge }">
    <OptionCard
      :icon="icon"
      :title="title"
      :description="description"
      :active="active"
      :disabled="disabled"
      :aria-disabled="disabled"
      @select="select"
    />
    <NTag v-if="badge" class="method__badge" size="small" :bordered="false">{{ badge }}</NTag>
  </div>
</template>

<style scoped>
.method {
  position: relative;
  display: grid;
  min-width: 0;
}

.method.is-disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.method.is-disabled > :first-child {
  pointer-events: none;
}

.method.has-badge > :first-child {
  padding-right: 72px;
}

.method__badge {
  position: absolute;
  top: var(--nw-sp-2);
  right: var(--nw-sp-2);
}
</style>
