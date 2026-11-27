<script setup lang="ts">
/** 活动信息：活动时间、报名时间（需要报名的活动）、奖励、参与要求、当前状态与时间节点。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCard, NStep, NSteps } from 'naive-ui'
import type { IncentiveActivityView } from '../../../../../shared/dto/incentive'
import { formatDate, formatDateTimeSec } from '../../../lib/date-format'
import { passedSteps, type ActivityStatus } from './detail-rules'

const props = defineProps<{ activity: IncentiveActivityView; status: ActivityStatus | null }>()
const { t } = useI18n()

const rows = computed(() => {
  const a = props.activity
  const range = (from: number | null, to: number | null) =>
    t('incentive.detail.range', { from: formatDate(from), to: formatDate(to) })
  return [
    { key: 'time', value: range(a.beginAt, a.endAt) },
    ...(a.needsSignUp ? [{ key: 'signUpTime', value: range(a.signUpBeginAt, a.signUpEndAt) }] : []),
    { key: 'reward', value: a.reward },
    { key: 'condition', value: a.condition },
    {
      key: 'current',
      value: props.status ? t(`incentive.status.${props.status}`) : t('incentive.detail.none')
    }
  ]
})
const current = computed(() => passedSteps(props.activity.steps, Date.now()))
</script>

<template>
  <NCard :title="t('incentive.detail.info')" size="small">
    <dl class="info">
      <template v-for="(row, i) in rows" :key="row.key">
        <dt class="nw-rise" :style="{ '--i': i }">{{ t(`incentive.detail.${row.key}`) }}</dt>
        <dd class="nw-rise" :style="{ '--i': i }">{{ row.value || t('incentive.detail.none') }}</dd>
      </template>
    </dl>
    <NSteps
      v-if="activity.steps.length"
      :current="current"
      status="finish"
      size="small"
      class="steps"
    >
      <NStep
        v-for="(s, i) in activity.steps"
        :key="i"
        :title="s.name"
        :description="formatDateTimeSec(s.at)"
      />
    </NSteps>
  </NCard>
</template>

<style scoped>
.info {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: var(--nw-sp-2) var(--nw-sp-4);
  margin: 0;
}

.info dt {
  color: var(--nw-text-3);
}

.info dd {
  margin: 0;
  white-space: pre-wrap;
  color: var(--nw-text);
}

.steps {
  margin-top: var(--nw-sp-5);
}
</style>
