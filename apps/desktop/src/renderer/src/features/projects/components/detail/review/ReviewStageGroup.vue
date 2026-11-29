<script setup lang="ts">
/** 一个阶段的结果：标题行为展开箭头、阶段名称与计数（第一个有错误的阶段带标签）；条目多时先显示一部分。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NTag } from 'naive-ui'
import { ChevronRight } from 'lucide-vue-next'
import type { ReviewFinding } from '../../../../../../../shared/dto/review'
import { collapseTransition } from '../../../../../lib/collapse-transition'
import type { StageGroup } from './review-findings'
import ReviewFindingRow from './ReviewFindingRow.vue'

/** 每组先显示的行数；结果很多时整页仍然流畅、不过长，其余由“显示全部”展开。 */
const INITIAL_ROWS = 20

const props = defineProps<{
  group: StageGroup
  /** 第一个有错误的阶段：机审每次只返回一个错误码，平台可能在这里停止。 */
  firstFailing: boolean
  /** 这个阶段整个跳过了（Python 阶段没有可用的环境或没有脚本）。 */
  skipped: boolean
}>()
const emit = defineEmits<{ openFile: [finding: ReviewFinding]; openDoc: [url: string] }>()
const { t } = useI18n()
const open = ref(props.group.findings.length > 0)
const showAll = ref(false)
watch(
  () => props.group.findings.length,
  (next, prev) => {
    if (prev === 0 && next > 0) open.value = true
    showAll.value = false
  }
)

const total = computed(() => props.group.counts.error + props.group.counts.warning)
const expandable = computed(() => props.group.findings.length > 0)
const visible = computed(() =>
  showAll.value ? props.group.findings : props.group.findings.slice(0, INITIAL_ROWS)
)
const summary = computed(() => {
  if (!total.value) return t(props.skipped ? 'review.result.skipped' : 'review.result.none')
  const { error, warning } = props.group.counts
  return [
    error ? t('review.counts.error', { n: error }) : null,
    warning ? t('review.counts.warning', { n: warning }) : null
  ]
    .filter((part): part is string => part !== null)
    .join(' · ')
})
</script>

<template>
  <section class="group" :class="{ 'is-empty': !expandable }">
    <button
      type="button"
      class="group__head"
      :disabled="!expandable"
      :aria-expanded="open && expandable"
      @click="open = !open"
    >
      <ChevronRight :size="16" class="group__chevron" :class="{ 'is-open': open && expandable }" />
      <span class="group__name">{{ t(`review.stages.${group.stage}`) }}</span>
      <span class="group__summary">
        {{ summary }}
      </span>
      <NTag v-if="firstFailing" size="small" type="error" :bordered="false" class="group__tag">
        {{ t('review.result.firstFailing') }}
      </NTag>
    </button>
    <Transition name="nw-collapse" v-bind="collapseTransition">
      <div v-if="open && expandable">
        <ul class="rows">
          <ReviewFindingRow
            v-for="(f, i) in visible"
            :key="i"
            :finding="f"
            @open-file="emit('openFile', f)"
            @open-doc="(url: string) => emit('openDoc', url)"
          />
        </ul>
        <div v-if="visible.length < group.findings.length" class="more">
          <NButton text type="primary" size="small" @click="showAll = true">
            {{ t('review.result.showAll', { n: group.findings.length }) }}
          </NButton>
        </div>
      </div>
    </Transition>
  </section>
</template>

<style scoped>
.group {
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-panel);
}

.group__head {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  width: 100%;
  min-width: 0;
  padding: var(--nw-sp-2) var(--nw-sp-3);
  border: 0;
  background: transparent;
  color: var(--nw-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.group__head:disabled {
  cursor: default;
}

.group__chevron {
  flex: none;
  color: var(--nw-text-3);
  transition: transform var(--nw-dur) var(--nw-ease);
}

.group__chevron.is-open {
  transform: rotate(90deg);
}

.is-empty .group__chevron {
  opacity: 0.35;
}

.group__name {
  flex: none;
  font-weight: 600;
}

.is-empty .group__name {
  font-weight: 400;
  color: var(--nw-text-2);
}

.group__summary {
  min-width: 0;
  overflow: hidden;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
  white-space: nowrap;
  text-overflow: ellipsis;
}

.group__tag {
  flex: none;
  margin-left: auto;
}

/* 各行共用一套列：等级图标、说明与位置、错误码 */
.rows {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr) max-content;
  column-gap: var(--nw-sp-3);
  margin: 0;
  padding: 0 var(--nw-sp-3) var(--nw-sp-1);
  list-style: none;
}

.more {
  padding: 0 var(--nw-sp-3) var(--nw-sp-2) calc(var(--nw-sp-3) + 16px + var(--nw-sp-3));
}
</style>
