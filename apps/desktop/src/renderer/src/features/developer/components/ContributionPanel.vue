<script setup lang="ts">
/** 月度能力贡献：模组榜的称号、排名与指数，以及排行榜（account-center.md §6）。 */
import { computed, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCard, NTag } from 'naive-ui'
import { BedDouble, CalendarClock, Dumbbell, Fish, Mountain, Rocket } from 'lucide-vue-next'
import type { ContributionView } from '../../../../../shared/dto/developer'
import { tierKey } from '../format'
import ContributionRank from './ContributionRank.vue'

const props = defineProps<{ contribution: ContributionView; nickname: string }>()
const { t } = useI18n()

// 插图按档位切换；网页端的插图是平台静态资源，这里自备图标
const ART: Readonly<Record<number, { icon: Component; tone: string }>> = {
  1: { icon: Mountain, tone: 'warning' },
  2: { icon: Rocket, tone: 'primary' },
  3: { icon: Dumbbell, tone: 'info' },
  4: { icon: Fish, tone: 'cyan' },
  5: { icon: BedDouble, tone: 'purple' }
}

const c = computed(() => props.contribution)
const hasData = computed(() => c.value.tier !== -1)
const art = computed(() => ART[c.value.tier] ?? { icon: CalendarClock, tone: 'info' })
const artStyle = computed(() => ({
  '--art-tone': `var(--nw-${art.value.tone})`,
  '--art-soft': `var(--nw-${art.value.tone}-soft)`
}))
const month = computed(() => {
  const m = c.value.month
  return m ? t('developer.contribution.month', { year: m.year, month: m.month }) : ''
})
const titleName = computed(() => c.value.title || t(tierKey(c.value.tier)))
</script>

<template>
  <div class="contribution">
    <NCard class="nw-rise" :style="{ '--i': 0 }">
      <div class="summary">
        <div class="summary__art" :style="artStyle">
          <component :is="art.icon" :size="44" />
        </div>
        <div class="summary__main">
          <div class="summary__head">
            <h3>{{ t('developer.contribution.title') }}</h3>
            <NTag size="small" :bordered="false" type="info">{{
              t('developer.contribution.board')
            }}</NTag>
          </div>
          <template v-if="hasData">
            <b class="summary__title">{{
              t('developer.contribution.achieved', { name: titleName })
            }}</b>
            <p v-if="c.tier === 5" class="summary__text">
              {{ t('developer.contribution.idle', { month }) }}
            </p>
            <dl v-else class="summary__stats">
              <div v-if="month">
                <dt>{{ t('developer.contribution.monthLabel') }}</dt>
                <dd>{{ month }}</dd>
              </div>
              <div>
                <dt>{{ t('developer.contribution.rank') }}</dt>
                <dd>{{ c.rank }}</dd>
              </div>
              <div>
                <dt>{{ t('developer.contribution.score') }}</dt>
                <dd>{{ c.score }}</dd>
              </div>
            </dl>
          </template>
          <template v-else>
            <b class="summary__title">{{ t('developer.contribution.none') }}</b>
            <p class="summary__text">{{ t('developer.contribution.noneDesc') }}</p>
          </template>
        </div>
      </div>
    </NCard>
    <ContributionRank :month="month" :nickname="nickname" />
  </div>
</template>

<style scoped>
.contribution {
  display: grid;
  gap: var(--nw-sp-4);
}

.summary {
  display: flex;
  gap: var(--nw-sp-5);
  align-items: flex-start;
}

.summary__art {
  display: grid;
  place-items: center;
  width: 104px;
  height: 104px;
  flex: none;
  border-radius: var(--nw-radius-lg);
  background: var(--art-soft);
  color: var(--art-tone);
}

.summary__main {
  display: grid;
  gap: var(--nw-sp-2);
  flex: 1;
  min-width: 0;
}

.summary__head {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
}

.summary__head h3 {
  margin: 0;
  font-size: var(--nw-fs-md);
}

.summary__title {
  font-size: var(--nw-fs-lg);
}

.summary__text {
  margin: 0;
  color: var(--nw-text-2);
}

.summary__stats {
  display: flex;
  gap: var(--nw-sp-6);
  margin: 0;
}

.summary__stats dt {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.summary__stats dd {
  margin: 2px 0 0;
  font-size: var(--nw-fs-lg);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
</style>
