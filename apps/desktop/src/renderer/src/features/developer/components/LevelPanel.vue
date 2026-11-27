<script setup lang="ts">
/** 基础等级：当前阶与级、进度条、经验刻度、下一阶与升阶任务、等级规则（account-center.md §5）。 */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCard, NProgress, NTag } from 'naive-ui'
import { ChevronUp, CircleCheck, CircleDashed } from 'lucide-vue-next'
import type { LevelScaleCell, LevelView } from '../../../../../shared/dto/developer'
import { formatExp } from '../format'
import LevelBadge from './LevelBadge.vue'

const props = defineProps<{ level: LevelView }>()
const { t } = useI18n()

// 进度条从 0 开始，挂载后再设为目标值，让填充有一次过渡
const shown = ref(0)
onMounted(() => requestAnimationFrame(() => (shown.value = props.level.percent)))

const progressText = computed(() => {
  const l = props.level
  if (!l.full) return formatExp(l.totalExp)
  return l.topClass ? t('developer.level.max') : t('developer.level.full')
})

function cellLabel(cell: LevelScaleCell): string {
  if (cell.kind === 'upgrade') return t('developer.level.upgrade')
  if (cell.kind === 'max') return t('developer.level.max')
  return t('developer.level.lv', { n: cell.level })
}
</script>

<template>
  <div class="level">
    <NCard class="nw-rise" :style="{ '--i': 0 }">
      <div class="hero">
        <LevelBadge :class-no="level.classNo" />
        <div class="hero__main">
          <span class="hero__label">{{ t('developer.level.currentClass') }}</span>
          <div class="hero__name">
            <b>{{ level.className }}</b>
            <NTag size="small" :bordered="false" type="success">{{
              t('developer.level.lv', { n: level.level })
            }}</NTag>
          </div>
        </div>
        <dl class="hero__stats">
          <div>
            <dt>{{ t('developer.level.exp') }}</dt>
            <dd>{{ progressText }}</dd>
          </div>
          <div v-if="!level.topClass || !level.full">
            <dt>{{ t('developer.level.threshold') }}</dt>
            <dd>{{ formatExp(level.expCeiling) }}</dd>
          </div>
        </dl>
      </div>
      <div class="progress">
        <span class="progress__label">{{ t('developer.level.progress') }}</span>
        <NProgress
          type="line"
          :percentage="shown"
          :show-indicator="false"
          :height="10"
          :border-radius="5"
          status="success"
        />
        <span class="progress__value">{{ Math.round(level.percent) }}%</span>
      </div>
      <ol class="scale">
        <li
          v-for="(cell, i) in level.scale"
          :key="`${cell.kind}-${cell.level}`"
          class="scale__cell nw-rise"
          :class="{ 'is-reached': cell.reached }"
          :style="{ '--i': i + 1 }"
        >
          <b>{{ cellLabel(cell) }}</b>
          <span>{{ formatExp(cell.exp) }}</span>
          <ChevronUp :size="16" class="scale__arrow" />
        </li>
      </ol>
    </NCard>
    <NCard v-if="level.next" size="small" class="nw-rise" :style="{ '--i': 2 }">
      <div class="next">
        <span class="next__label">{{ t('developer.level.next') }}</span>
        <LevelBadge :class-no="level.classNo + 1" small />
        <b>{{ level.next.className }}</b>
        <NTag size="small" :bordered="false" :type="level.next.achieved ? 'success' : 'default'">
          <template #icon>
            <CircleCheck v-if="level.next.achieved" :size="14" />
            <CircleDashed v-else :size="14" />
          </template>
          {{ level.next.achieved ? t('developer.level.achieved') : t('developer.level.pending') }}
        </NTag>
      </div>
      <p v-if="level.next.condition" class="next__task">
        <span>{{ t('developer.level.task') }}</span>
        {{ level.next.condition }}
      </p>
    </NCard>
    <NCard v-else size="small" class="nw-rise" :style="{ '--i': 2 }">
      <p class="next__task">{{ t('developer.level.topClass') }}</p>
    </NCard>
  </div>
</template>

<style scoped>
.level {
  display: grid;
  gap: var(--nw-sp-4);
}

.hero {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-4);
  flex-wrap: wrap;
}

.hero__main {
  display: grid;
  gap: 2px;
  flex: 1;
  min-width: 160px;
}

.hero__label,
.progress__label,
.next__label,
.hero__stats dt {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.hero__name {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
}

.hero__name b {
  font-size: var(--nw-fs-xl);
}

.hero__stats {
  display: flex;
  gap: var(--nw-sp-6);
  margin: 0;
}

.hero__stats dd {
  margin: 2px 0 0;
  font-size: var(--nw-fs-lg);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.progress {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) 48px;
  align-items: center;
  gap: var(--nw-sp-3);
  margin-top: var(--nw-sp-5);
}

.progress__value {
  text-align: right;
  font-variant-numeric: tabular-nums;
  color: var(--nw-text-2);
}

.scale {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(88px, 1fr));
  gap: var(--nw-sp-2);
  margin: var(--nw-sp-4) 0 0;
  padding: 0;
  list-style: none;
}

.scale__cell {
  display: grid;
  justify-items: center;
  gap: 2px;
  padding: var(--nw-sp-2);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-strong);
  color: var(--nw-text-3);
  font-variant-numeric: tabular-nums;
  transition:
    background-color var(--nw-dur) var(--nw-ease),
    color var(--nw-dur) var(--nw-ease);
}

.scale__cell.is-reached {
  background: var(--nw-primary-soft);
  color: var(--nw-text);
}

.scale__cell span {
  font-size: var(--nw-fs-xs);
}

.scale__arrow {
  color: var(--nw-text-disabled);
}

.is-reached .scale__arrow {
  color: var(--nw-primary-hover);
}

.next {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  flex-wrap: wrap;
}

.next__task {
  margin: var(--nw-sp-3) 0 0;
  white-space: pre-wrap;
  color: var(--nw-text-2);
}

.next__task span {
  color: var(--nw-text-3);
}
</style>
