<script setup lang="ts">
/** 日志行：虚拟列表，可换行；按级别着色，可选语法着色，查找命中高亮；跟随时新行到来自动滚到底，向上翻看时暂停跟随。 */
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NVirtualList, type VirtualListInst } from 'naive-ui'
import { rangesIn, type Matcher, type ShownLine } from '../log-filter'
import { plainTokens, tokenize, withHits, type SourceRef } from '../log-tokens'

const props = defineProps<{
  lines: readonly ShownLine[]
  matcher: Matcher
  /** 当前命中所在的行。 */
  currentSeq: number | null
  fontSize: number
  /** 语法着色；日志很多时可以关闭。错误行始终整行红色。 */
  syntax: boolean
}>()
const follow = defineModel<boolean>('follow', { required: true })
/** 点击 Traceback 里的文件位置。 */
const emit = defineEmits<{ openSource: [ref: SourceRef] }>()
const { t } = useI18n()
const list = ref<VirtualListInst | null>(null)
const lineHeight = computed(() => Math.round(props.fontSize * 1.6))

/** 只对虚拟列表正在渲染的行分段。 */
function segmentsOf(line: ShownLine) {
  const tokens =
    props.syntax && line.level !== 'error' ? tokenize(line.text) : plainTokens(line.text)
  return withHits(tokens, rangesIn(line.text, props.matcher))
}

watch(
  () => [props.lines.length, props.lines.at(-1)?.seq] as const,
  () => {
    if (follow.value) void nextTick(() => list.value?.scrollTo({ position: 'bottom' }))
  }
)
watch(follow, (on) => on && list.value?.scrollTo({ position: 'bottom' }))

function onScroll(event: Event): void {
  const el = event.target as HTMLElement
  const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - lineHeight.value * 2
  if (follow.value !== atBottom) follow.value = atBottom
}

defineExpose({
  scrollToSeq(seq: number) {
    const index = props.lines.findIndex((l) => l.seq === seq)
    if (index < 0) return
    follow.value = false
    list.value?.scrollTo({ index })
  }
})
</script>

<template>
  <div class="view" :style="{ fontSize: `${fontSize}px`, '--line': `${lineHeight}px` }">
    <NVirtualList
      ref="list"
      class="list nw-selectable"
      :items="lines as ShownLine[]"
      :item-size="lineHeight"
      item-resizable
      key-field="seq"
      @scroll="onScroll"
    >
      <template #default="{ item }">
        <div class="line" :class="[`is-${item.level}`, { 'is-current': item.seq === currentSeq }]">
          <span
            v-for="(s, i) in segmentsOf(item)"
            :key="i"
            :class="[`tk-${s.kind}`, { 'is-hit': s.hit }]"
            :title="s.ref ? t('logs.openSource') : undefined"
            @click="s.ref && emit('openSource', s.ref)"
            >{{ s.text }}</span
          >
        </div>
      </template>
    </NVirtualList>
    <p v-if="lines.length === 0" class="empty">{{ t('logs.noLines') }}</p>
  </div>
</template>

<style scoped>
.view {
  position: relative;
  min-height: 0;
  font-family: var(--nw-mono);
  background: var(--nw-bg-panel);
}

.list {
  height: 100%;
}

.line {
  min-height: var(--line);
  padding: 0 var(--nw-sp-3);
  line-height: var(--line);
  color: var(--nw-text-2);
  white-space: pre-wrap;
  word-break: break-all;
}

.line.is-current {
  background: color-mix(in srgb, var(--nw-find-current) 18%, transparent);
}

.tk-stamp {
  color: var(--nw-text-3);
}

.is-info .tk-stamp,
.is-plain .tk-stamp,
.is-success .tk-stamp,
.is-debug .tk-stamp {
  color: var(--nw-log-stamp);
}

.tk-lv-info {
  color: var(--nw-success);
}

.tk-lv-debug {
  color: var(--nw-info);
}

.tk-lv-warn {
  color: var(--nw-warning);
}

.tk-tag {
  color: var(--nw-text-3);
}

.tk-number {
  color: var(--nw-log-number);
}

.tk-string {
  color: var(--nw-log-string);
}

.tk-repr {
  color: var(--nw-log-repr);
}

.tk-link {
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}

.tk-link:hover {
  color: var(--nw-primary);
}

.is-hit {
  border-radius: 2px;
  background: var(--nw-find-match);
}

.is-error {
  color: var(--nw-error);
}

.is-warn {
  color: var(--nw-warning);
}

.is-debug {
  color: var(--nw-info);
}

.is-success {
  color: var(--nw-success);
}

.is-info {
  color: var(--nw-text);
}

.empty {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  margin: 0;
  color: var(--nw-text-3);
  font-family: var(--nw-font, inherit);
  pointer-events: none;
}
</style>
