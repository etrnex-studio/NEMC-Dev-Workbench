<script setup lang="ts">
/** 侧栏收起态悬停浮层：传送到 body 避免被侧栏滚动容器裁切，以圆角长方形展示功能名与状态摘要。 */
export interface SideNavFlyoutItem {
  readonly label: string
  readonly meta?: string | null
  readonly tone?: 'default' | 'primary' | 'info' | 'warning' | 'error'
  readonly x: number
  readonly y: number
}

defineProps<{ item: SideNavFlyoutItem | null }>()
</script>

<template>
  <Teleport to="body">
    <Transition name="nw-flyout">
      <div
        v-if="item"
        class="flyout"
        role="tooltip"
        :style="{ left: `${item.x}px`, top: `${item.y}px` }"
      >
        <span class="flyout__label">{{ item.label }}</span>
        <span v-if="item.meta" class="flyout__meta" :class="`is-${item.tone ?? 'default'}`">
          {{ item.meta }}
        </span>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.flyout {
  position: fixed;
  z-index: 2000;
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
  padding: 6px 12px;
  border: 1px solid var(--nw-border-strong);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-overlay);
  color: var(--nw-text);
  font-size: var(--nw-fs-sm);
  font-weight: 500;
  line-height: 1.3;
  white-space: nowrap;
  box-shadow: 0 8px 20px var(--nw-shadow);
  pointer-events: none;
  transform: translateY(-50%);
}

.flyout__meta {
  padding: 1px 6px;
  border-radius: var(--nw-radius-sm);
  background: var(--nw-bg-strong);
  color: var(--nw-text-2);
  font-size: var(--nw-fs-xs);
  font-weight: 400;
}

.flyout__meta.is-primary {
  background: var(--nw-primary-soft);
  color: var(--nw-primary-hover);
}

.flyout__meta.is-info {
  background: var(--nw-info-soft);
  color: var(--nw-info);
}

.flyout__meta.is-warning {
  background: var(--nw-warning-soft);
  color: var(--nw-warning);
}

.flyout__meta.is-error {
  background: var(--nw-error-soft);
  color: var(--nw-error);
}
</style>
