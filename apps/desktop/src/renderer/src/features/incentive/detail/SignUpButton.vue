<script setup lang="ts">
/** 报名按钮：只有“报名”可点，其余状态置灰；报名未开始、已结束、未达条件时悬停显示原因。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NTooltip } from 'naive-ui'
import { formatDateTimeSec } from '../../../lib/date-format'
import type { SignUpState } from './detail-rules'

const props = defineProps<{
  state: Exclude<SignUpState, 'hidden'>
  signUpBeginAt: number | null
  loading: boolean
}>()
const emit = defineEmits<{ signUp: [] }>()
const { t } = useI18n()

const LABEL: Readonly<Record<Exclude<SignUpState, 'hidden'>, string>> = {
  joined: 'incentive.signUp.joined',
  open: 'incentive.signUp.open',
  none: 'incentive.signUp.open',
  notStarted: 'incentive.signUp.notStarted',
  ended: 'incentive.signUp.ended',
  ineligible: 'incentive.signUp.ineligible'
}

const tip = computed(() => {
  if (props.state === 'notStarted') {
    return t('incentive.signUp.notStartedTip', { at: formatDateTimeSec(props.signUpBeginAt) })
  }
  if (props.state === 'ended') return t('incentive.signUp.endedTip')
  return props.state === 'ineligible' ? t('incentive.signUp.ineligibleTip') : ''
})
</script>

<template>
  <NTooltip :disabled="!tip" placement="top">
    <template #trigger>
      <span class="trigger">
        <NButton
          :type="state === 'open' ? 'primary' : 'default'"
          :disabled="state !== 'open'"
          :loading="loading"
          @click="emit('signUp')"
          >{{ t(LABEL[state]) }}</NButton
        >
      </span>
    </template>
    {{ tip }}
  </NTooltip>
</template>

<style scoped>
.trigger {
  display: inline-flex;
}
</style>
