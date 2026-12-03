<script setup lang="ts">
/** 工具权限的三段开关：选中块滑到新位置并换色；不可选的段锁定不隐藏；value 为 null 时（分组里各不相同）不显示选中块。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NTooltip } from 'naive-ui'
import { MCP_PERMISSIONS, type McpPermission } from '../../../../../shared/dto/mcp'

const props = defineProps<{
  value: McpPermission | null
  choices: readonly McpPermission[]
  disabled?: boolean
  /** 不可选的段悬停时的说明。 */
  lockedHint?: string
}>()
const emit = defineEmits<{ change: [permission: McpPermission] }>()
const { t } = useI18n()

const index = computed(() => (props.value ? MCP_PERMISSIONS.indexOf(props.value) : -1))

function pick(permission: McpPermission): void {
  if (props.disabled || permission === props.value || !props.choices.includes(permission)) return
  emit('change', permission)
}
</script>

<template>
  <div class="perm" role="radiogroup" :class="{ 'is-disabled': disabled }">
    <span
      class="perm__thumb"
      :class="[`is-${value ?? 'none'}`, { 'is-hidden': index < 0 }]"
      :style="{ transform: `translateX(${Math.max(index, 0) * 100}%)` }"
    />
    <NTooltip
      v-for="p in MCP_PERMISSIONS"
      :key="p"
      :disabled="choices.includes(p) || !lockedHint"
      placement="top"
    >
      <template #trigger>
        <button
          type="button"
          role="radio"
          class="perm__option"
          :class="{ 'is-on': p === value, 'is-locked': !choices.includes(p) }"
          :aria-checked="p === value"
          :disabled="disabled || !choices.includes(p)"
          @click="pick(p)"
        >
          {{ t(`mcp.permissions.${p}`) }}
        </button>
      </template>
      {{ lockedHint }}
    </NTooltip>
  </div>
</template>

<style scoped>
.perm {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, 56px);
  height: var(--nw-h-sm);
  padding: 2px;
  border: 1px solid var(--nw-border-control);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-panel);
}

.perm__thumb {
  position: absolute;
  top: 2px;
  bottom: 2px;
  left: 2px;
  width: 56px;
  border-radius: var(--nw-radius-sm);
  transition:
    transform var(--nw-dur) var(--nw-ease),
    background-color var(--nw-dur) var(--nw-ease),
    opacity var(--nw-dur) var(--nw-ease);
}

.perm__thumb.is-allow {
  background: var(--nw-primary-soft);
  box-shadow: inset 0 0 0 1px var(--nw-primary);
}

.perm__thumb.is-ask {
  background: var(--nw-warning-soft);
  box-shadow: inset 0 0 0 1px var(--nw-warning);
}

.perm__thumb.is-deny {
  background: var(--nw-bg-strong);
}

.perm__thumb.is-hidden {
  opacity: 0;
}

.perm__option {
  position: relative;
  border: 0;
  border-radius: var(--nw-radius-sm);
  background: transparent;
  color: var(--nw-text-3);
  font: inherit;
  font-size: var(--nw-fs-xs);
  cursor: pointer;
  transition: color var(--nw-dur) var(--nw-ease);
}

.perm__option:hover:not(:disabled) {
  color: var(--nw-text);
}

.perm__option.is-on {
  color: var(--nw-text);
  font-weight: 600;
}

.perm__option.is-locked {
  color: var(--nw-text-disabled);
  cursor: not-allowed;
  text-decoration: line-through;
}

.is-disabled .perm__option:not(.is-locked) {
  cursor: default;
}
</style>
