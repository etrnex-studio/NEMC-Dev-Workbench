<script setup lang="ts">
/** 帮助提示：一个小图标，悬停或聚焦时显示说明。卡片与表单里的长说明放进这里，正文只留必要的信息。 */
import { CircleHelp } from 'lucide-vue-next'
import { NPopover } from 'naive-ui'

defineProps<{ text?: string }>()
</script>

<template>
  <NPopover trigger="hover" placement="bottom-start" :delay="120" :style="{ maxWidth: '360px' }">
    <template #trigger>
      <span class="help-tip" tabindex="0" @click.stop>
        <CircleHelp :size="14" />
      </span>
    </template>
    <div class="help-tip__body">
      <slot>{{ text }}</slot>
    </div>
  </NPopover>
</template>

<style scoped>
.help-tip {
  display: inline-flex;
  align-items: center;
  color: var(--nw-text-3);
  cursor: help;
  vertical-align: middle;
  user-select: none;
  transition: color var(--nw-dur-fast) var(--nw-ease);
}

.help-tip:hover,
.help-tip:focus-visible {
  color: var(--nw-text-2);
  outline: none;
}

.help-tip__body {
  font-size: var(--nw-fs-sm);
  line-height: 1.6;
  white-space: pre-line;
}
</style>
