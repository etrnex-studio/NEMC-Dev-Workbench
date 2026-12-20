<script setup lang="ts">
/**
 * 一条结果：等级图标、说明、位置（能对应到项目文件时可在 VS Code 中打开）与错误码链接；
 * 非白名单导入另有白名单链接，命中差异表的带“口径不一致”标签，悬停显示说明与建议写法。
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NPopover, NTag } from 'naive-ui'
import { CircleX, TriangleAlert } from 'lucide-vue-next'
import { REVIEW_DOCS, type ReviewFinding } from '../../../../../../../shared/dto/review'
import MarqueeText from '../../../../../components/base/MarqueeText.vue'
import { findingMessage, gapText, locationText, translator } from './review-findings'

const props = defineProps<{ finding: ReviewFinding }>()
const emit = defineEmits<{ openFile: []; openDoc: [url: string] }>()
const i18n = useI18n()
const { t } = i18n
const tr = translator(i18n)

const text = computed(() => findingMessage(props.finding, tr))
const location = computed(() => locationText(props.finding))
const gap = computed(() => (props.finding.gap ? gapText(props.finding.gap, tr) : null))
</script>

<template>
  <li class="row">
    <span
      class="row__icon"
      :class="finding.severity"
      role="img"
      :aria-label="t(`review.severity.${finding.severity}`)"
    >
      <CircleX v-if="finding.severity === 'error'" :size="16" />
      <TriangleAlert v-else :size="16" />
    </span>
    <div class="row__main">
      <div class="row__text nw-selectable">{{ text }}</div>
      <div v-if="location || gap || finding.rule === 'not-whitelisted'" class="row__meta">
        <button
          v-if="location && finding.projectFile"
          type="button"
          class="row__file is-link"
          :title="t('review.result.openFile')"
          @click="emit('openFile')"
        >
          <MarqueeText :text="location" />
        </button>
        <MarqueeText v-else-if="location" class="row__file nw-selectable" :text="location" />
        <NPopover
          v-if="gap"
          trigger="hover"
          placement="bottom-start"
          :delay="120"
          :style="{ maxWidth: '360px' }"
        >
          <template #trigger>
            <NTag size="tiny" type="warning" :bordered="false" class="row__gap" tabindex="0">
              {{ t('review.result.gap') }}
            </NTag>
          </template>
          <div class="gap">
            <div>{{ gap.explain }}</div>
            <div v-if="gap.suggest">{{ t('review.result.suggest', { text: gap.suggest }) }}</div>
          </div>
        </NPopover>
        <button
          v-if="finding.rule === 'not-whitelisted'"
          type="button"
          class="row__link"
          @click="emit('openDoc', REVIEW_DOCS.whitelist)"
        >
          {{ t('review.result.whitelist') }}
        </button>
      </div>
    </div>
    <button
      v-if="finding.code !== null"
      type="button"
      class="row__link row__code"
      @click="emit('openDoc', REVIEW_DOCS.errors)"
    >
      {{ t('review.result.code', { code: finding.code }) }}
    </button>
    <span v-else />
  </li>
</template>

<style scoped>
.row {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  align-items: start;
  padding: var(--nw-sp-2) 0;
  border-top: 1px solid var(--nw-border);
  font-size: var(--nw-fs-sm);
}

.row__icon {
  display: inline-flex;
  padding-top: 1px;
}

.row__icon.error {
  color: var(--nw-error);
}

.row__icon.warning {
  color: var(--nw-warning);
}

.row__main {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.row__text {
  color: var(--nw-text);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.row__meta {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}

.row__file {
  flex: 0 1 auto;
  min-width: 0;
  font-family: var(--nw-mono);
}

button.row__file,
.row__link {
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  cursor: pointer;
}

button.row__file {
  display: flex;
  max-width: 100%;
  font-family: var(--nw-mono);
  color: var(--nw-text-2);
  text-align: left;
  text-decoration: underline;
  text-decoration-color: var(--nw-border-strong);
  text-underline-offset: 2px;
  transition: color var(--nw-dur-fast) var(--nw-ease);
}

button.row__file:hover,
button.row__file:focus-visible {
  color: var(--nw-primary);
  outline: none;
}

.row__gap {
  flex: none;
  cursor: help;
}

.row__link {
  flex: none;
  color: var(--nw-link);
  font-size: var(--nw-fs-xs);
  white-space: nowrap;
}

.row__link:hover,
.row__link:focus-visible {
  text-decoration: underline;
  outline: none;
}

/* 各组的列宽不同，错误码靠右，整张卡片里对齐 */
.row__code {
  justify-self: end;
  padding-top: 2px;
  text-align: right;
}

.gap {
  display: grid;
  gap: var(--nw-sp-1);
  font-size: var(--nw-fs-sm);
  line-height: 1.6;
}
</style>
