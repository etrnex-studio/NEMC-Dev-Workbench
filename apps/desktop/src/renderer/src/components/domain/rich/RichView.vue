<script setup lang="ts">
/** 只读展示富文本：经 Quill 解析后渲染，只保留支持的格式，不直接插入原始 HTML；app 色调用于界面内的详情页。 */
import { onMounted, ref, shallowRef, watch } from 'vue'
import { RICH_PAPER } from '../../../theme/tokens'
import { createRichQuill, type RichQuill, type RichToolset } from './rich-quill'

const props = withDefaults(
  defineProps<{ html: string; toolset?: RichToolset; tone?: 'paper' | 'app' }>(),
  { toolset: 'full', tone: 'paper' }
)
const host = ref<HTMLElement | null>(null)
const rich = shallowRef<RichQuill | null>(null)
const paper =
  props.tone === 'paper'
    ? { '--rich-ink': RICH_PAPER.text, '--rich-link': RICH_PAPER.link }
    : { '--rich-ink': RICH_PAPER.idleText, '--rich-link': RICH_PAPER.idleLink }

onMounted(() => {
  if (!host.value) return
  rich.value = createRichQuill(host.value, { toolset: props.toolset, readOnly: true })
  rich.value.load(props.html)
})

watch(
  () => props.html,
  (html) => rich.value?.load(html)
)
</script>

<template>
  <div ref="host" class="rich-view" :style="paper" />
</template>

<style scoped>
.rich-view {
  color: var(--rich-ink);
  font-family: var(--nw-font);
}

.rich-view :deep(.ql-editor) {
  padding: 0;
  font-size: inherit;
  line-height: inherit;
  white-space: pre-wrap;
}

.rich-view :deep(.ql-editor a) {
  color: var(--rich-link);
}

.rich-view :deep(.ql-editor img) {
  max-width: 100%;
}
</style>
