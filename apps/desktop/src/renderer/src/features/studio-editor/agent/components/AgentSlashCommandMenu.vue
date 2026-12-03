<script setup lang="ts">
/** 输入区 / 斜杠命令补全候选列表。 */
import type { AgentChatSlashCommand } from '../../../../../../shared/dto/agent-chat'

defineProps<{ readonly commands: readonly AgentChatSlashCommand[] }>()
const emit = defineEmits<{ select: [name: string] }>()
</script>

<template>
  <div v-if="commands.length > 0" class="cmd-menu">
    <button
      v-for="cmd in commands"
      :key="cmd.name"
      type="button"
      class="cmd-menu__item"
      @click="emit('select', cmd.name)"
    >
      <span class="cmd-menu__name">{{ `/${cmd.name}` }}</span>
      <span class="cmd-menu__desc">{{ cmd.description }}</span>
    </button>
  </div>
</template>

<style scoped>
.cmd-menu {
  display: grid;
  gap: 2px;
  padding: 4px;
  border: 1px solid var(--nw-border-strong);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-overlay);
  max-height: 180px;
  overflow-y: auto;
}

.cmd-menu__item {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 4px 6px;
  border: none;
  border-radius: var(--nw-radius-sm);
  background: transparent;
  color: var(--nw-text);
  font-size: var(--nw-fs-xs);
  cursor: pointer;
  text-align: left;
  min-width: 0;
}

.cmd-menu__item:hover {
  background: var(--nw-bg-strong);
}

.cmd-menu__name {
  flex: none;
  font-family: var(--nw-mono);
  color: var(--nw-primary-hover);
}

.cmd-menu__desc {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--nw-text-3);
}
</style>
