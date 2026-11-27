<script setup lang="ts">
/** 可折叠的分组：标题、数量与内容；折叠状态由外层保存。 */
import { ChevronDown } from 'lucide-vue-next'

defineProps<{ title: string; count: number; collapsed: boolean }>()
const emit = defineEmits<{ toggle: [] }>()
</script>

<template>
  <section class="group" :class="{ 'is-collapsed': collapsed }">
    <button type="button" class="group__head" :aria-expanded="!collapsed" @click="emit('toggle')">
      <ChevronDown :size="14" class="group__chevron" />
      <span class="group__title">{{ title }}</span>
      <span class="group__count">{{ count }}</span>
    </button>
    <div v-show="!collapsed" class="group__body">
      <slot />
    </div>
  </section>
</template>

<style scoped>
.group {
  display: grid;
  gap: var(--nw-sp-2);
}

.group__head {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
  justify-self: start;
  padding: 2px var(--nw-sp-1);
  border: 0;
  border-radius: var(--nw-radius-sm);
  background: transparent;
  color: var(--nw-text-2);
  font: inherit;
  font-size: var(--nw-fs-sm);
  font-weight: 600;
  cursor: pointer;
}

.group__head:hover {
  color: var(--nw-text);
}

.group__chevron {
  transition: transform var(--nw-dur) var(--nw-ease);
}

.group.is-collapsed .group__chevron {
  transform: rotate(-90deg);
}

.group__count {
  min-width: 20px;
  padding: 0 6px;
  border-radius: 10px;
  background: var(--nw-bg-strong);
  color: var(--nw-text-3);
  font-weight: 400;
  text-align: center;
}
</style>
