<script setup lang="ts">
/** 平台正文（主进程已转成段落与链接片段）；链接由系统浏览器打开。可选高亮关键词。 */
import type { RichText } from '../../../../../shared/dto/community'
import { splitHighlight } from '../highlight'

const props = defineProps<{ body: RichText; highlight?: string }>()
const emit = defineEmits<{ link: [url: string] }>()

const parts = (text: string) => splitHighlight(text, props.highlight ?? '')
</script>

<template>
  <div class="rich nw-selectable">
    <p v-for="(paragraph, i) in body" :key="i" class="rich__p">
      <template v-for="(segment, j) in paragraph" :key="j">
        <a v-if="segment.url" class="rich__link" @click="emit('link', segment.url)">{{
          segment.text
        }}</a>
        <template v-else>
          <template v-for="(part, k) in parts(segment.text)" :key="k">
            <mark v-if="part.hit" class="rich__hit">{{ part.text }}</mark>
            <template v-else>{{ part.text }}</template>
          </template>
        </template>
      </template>
    </p>
  </div>
</template>

<style scoped>
.rich {
  display: grid;
  gap: var(--nw-sp-2);
  line-height: 1.7;
  color: var(--nw-text);
  word-break: break-word;
}

.rich__p {
  margin: 0;
  white-space: pre-wrap;
}

.rich__link {
  color: var(--nw-primary);
  cursor: pointer;
  transition: color var(--nw-dur) var(--nw-ease);
}

.rich__link:hover {
  color: var(--nw-primary-hover);
}

.rich__hit {
  padding: 0 1px;
  border-radius: var(--nw-radius-sm);
  background: var(--nw-warning-soft);
  color: var(--nw-warning);
}
</style>
