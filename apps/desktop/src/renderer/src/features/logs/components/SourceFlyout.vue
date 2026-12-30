<script setup lang="ts">
/** 日志侧栏收起态悬停浮层：传送到 body 避免被滚动容器裁切，展示实例全名、状态与项目时间。 */
export interface SourceFlyoutItem {
  readonly title: string
  readonly subtitle?: string | null
  readonly badge?: string | null
  readonly tone?: 'default' | 'success' | 'info' | 'error'
  readonly errorText?: string | null
  readonly shortcut?: string | null
  readonly x: number
  readonly y: number
}

defineProps<{ item: SourceFlyoutItem | null }>()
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
        <div class="flyout__row">
          <span class="flyout__title">{{ item.title }}</span>
          <span v-if="item.badge" class="flyout__badge" :class="`is-${item.tone ?? 'default'}`">
            {{ item.badge }}
          </span>
          <span v-if="item.errorText" class="flyout__badge is-error">{{ item.errorText }}</span>
          <kbd v-if="item.shortcut" class="flyout__kbd">{{ item.shortcut }}</kbd>
        </div>
        <div v-if="item.subtitle" class="flyout__sub">{{ item.subtitle }}</div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.flyout {
  position: fixed;
  z-index: 2000;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 2px;
  max-width: 360px;
  padding: 7px 12px;
  overflow: hidden;
  border: 1px solid var(--nw-border-strong);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-overlay);
  color: var(--nw-text);
  box-shadow: 0 8px 20px var(--nw-shadow);
  pointer-events: none;
  transform: translateY(-50%);
}

.flyout__row {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.flyout__title {
  min-width: 0;
  overflow: hidden;
  font-size: var(--nw-fs-sm);
  font-weight: 500;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.flyout__sub {
  min-width: 0;
  overflow: hidden;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.flyout__badge {
  flex: none;
  padding: 1px 6px;
  border-radius: var(--nw-radius-sm);
  background: var(--nw-bg-strong);
  color: var(--nw-text-2);
  font-size: var(--nw-fs-xs);
  white-space: nowrap;
}

.flyout__badge.is-success {
  background: color-mix(in srgb, var(--nw-success) 18%, transparent);
  color: var(--nw-success);
}

.flyout__badge.is-info {
  background: color-mix(in srgb, var(--nw-info) 18%, transparent);
  color: var(--nw-info);
}

.flyout__badge.is-error {
  background: var(--nw-error-soft);
  color: var(--nw-error);
}

.flyout__kbd {
  padding: 1px 5px;
  border: 1px solid var(--nw-border-strong);
  border-radius: var(--nw-radius-sm);
  color: var(--nw-text-2);
  font: var(--nw-fs-xs) var(--nw-mono);
}
</style>
