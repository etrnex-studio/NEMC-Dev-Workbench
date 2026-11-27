<script setup lang="ts">
/** 信用分：12 颗心、分数与信用状态、说明与违规记录（account-center.md §7）。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCard, NTag } from 'naive-ui'
import { Heart } from 'lucide-vue-next'
import { creditLevel } from '../format'
import RuleBreakTable from './RuleBreakTable.vue'

const props = defineProps<{ score: number; appealUrl: string }>()
const { t } = useI18n()

const HEARTS = Array.from({ length: 12 }, (_, i) => i)
const TAG_TYPE = { excellent: 'success', good: 'info', poor: 'error' } as const
const level = computed(() => creditLevel(props.score))
</script>

<template>
  <div class="credit">
    <NCard class="nw-rise" :style="{ '--i': 0 }">
      <div class="score">
        <div class="score__main">
          <span class="score__label">{{ t('developer.credit.title') }}</span>
          <div class="score__value">
            <b>{{ t('developer.credit.score', { n: score }) }}</b>
            <NTag size="small" :bordered="false" :type="TAG_TYPE[level]">{{
              t(`developer.credit.status.${level}`)
            }}</NTag>
          </div>
        </div>
        <ol class="hearts">
          <li
            v-for="i in HEARTS"
            :key="i"
            class="nw-rise"
            :class="{ 'is-lit': i < score }"
            :style="{ '--i': i }"
          >
            <Heart :size="24" :fill="i < score ? 'currentColor' : 'none'" />
          </li>
        </ol>
      </div>
    </NCard>
    <RuleBreakTable :appeal-url="appealUrl" />
  </div>
</template>

<style scoped>
.credit {
  display: grid;
  gap: var(--nw-sp-4);
}

.score {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-5);
  flex-wrap: wrap;
}

.score__main {
  display: grid;
  gap: var(--nw-sp-1);
}

.score__label {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.score__value {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
}

.score__value b {
  font-size: var(--nw-fs-xl);
  font-variant-numeric: tabular-nums;
}

.hearts {
  display: grid;
  grid-template-columns: repeat(12, 24px);
  gap: var(--nw-sp-2);
  margin: 0;
  padding: 0;
  list-style: none;
  color: var(--nw-text-disabled);
}

.hearts .is-lit {
  color: var(--nw-error);
}
</style>
