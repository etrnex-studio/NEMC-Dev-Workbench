<script setup lang="ts">
/** 卡片标题：标题文字，可带帮助提示与外部链接（例如上游项目），放在 NCard 的 header 插槽里。 */
import { ExternalLink } from 'lucide-vue-next'
import HelpTip from './HelpTip.vue'

defineProps<{
  title: string
  help?: string
  /** 链接文字（例如 wolfpld/tracy）；点击时触发 open。 */
  link?: string
}>()
const emit = defineEmits<{ open: [] }>()
</script>

<template>
  <span class="card-title">
    <span>{{ title }}</span>
    <HelpTip v-if="help" :text="help" />
    <a v-if="link" class="card-title__link" @click="emit('open')">
      {{ link }}
      <ExternalLink :size="12" />
    </a>
  </span>
</template>

<style scoped>
.card-title {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.card-title__link {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: var(--nw-fs-sm);
  font-weight: 400;
  color: var(--nw-text-3);
  cursor: pointer;
  transition: color var(--nw-dur-fast) var(--nw-ease);
}

.card-title__link:hover {
  color: var(--nw-primary);
}
</style>
