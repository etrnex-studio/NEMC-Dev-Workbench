<script setup lang="ts">
/**
 * 合作整合包：步骤条、参与成员、邀请链接（仅发起者）与底部的流程按钮。
 * 底部对发起者总是显示，对参与者只在“全员确认”步骤显示。
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NAvatar, NButton, NCard, NStep, NSteps } from 'naive-ui'
import { Copy, RefreshCw, UserRound } from 'lucide-vue-next'
import type { ComboUnionView } from '../../../../../../../shared/dto/resources'
import { UNION_MIN_ITEMS } from './combo-rules'

const props = defineProps<{
  union: ComboUnionView
  partner: boolean
  itemCount: number
  busy?: boolean
}>()
const emit = defineEmits<{
  lock: []
  open: []
  partnerConfirm: []
  finalConfirm: []
  refresh: []
  copy: []
}>()
const { t } = useI18n()
const STEPS = ['s0', 's1', 's2', 's3', 's4'] as const

const step = computed(() => props.union.step)
const tooFew = computed(() => props.itemCount < UNION_MIN_ITEMS)
const showFooter = computed(() => !props.partner || step.value === 2)
</script>

<template>
  <NCard size="small" class="union nw-rise">
    <NSteps
      :current="Math.min(step, 4) + 1"
      :status="step >= 5 ? 'finish' : 'process'"
      size="small"
    >
      <NStep v-for="key in STEPS" :key="key" :title="t(`resources.combo.union.steps.${key}`)" />
    </NSteps>
    <div class="union__row">
      <span class="union__label">{{ t('resources.combo.union.members') }}</span>
      <div class="union__members">
        <span
          v-for="(m, i) in union.members"
          :key="`${m.nickname}-${i}`"
          class="union__member nw-rise"
          :style="{ '--i': i }"
        >
          <NAvatar round :size="24" :src="m.avatarUrl || undefined">
            <UserRound v-if="!m.avatarUrl" :size="14" />
          </NAvatar>
          {{ m.nickname }}
        </span>
      </div>
    </div>
    <div v-if="!partner" class="union__row">
      <span class="union__label">{{ t('resources.combo.union.invite') }}</span>
      <code class="union__link">{{ union.inviteLink }}</code>
      <NButton size="small" :disabled="busy" @click="emit('refresh')"
        ><RefreshCw :size="14" />{{ t('resources.combo.union.refresh') }}</NButton
      >
      <NButton size="small" @click="emit('copy')"
        ><Copy :size="14" />{{ t('resources.combo.union.copy') }}</NButton
      >
    </div>
    <div v-if="showFooter" class="union__footer">
      <NAlert v-if="tooFew" type="warning" :show-icon="true" class="union__alert">{{
        t('resources.combo.union.minItems')
      }}</NAlert>
      <template v-if="!partner">
        <NButton
          v-if="step === 0"
          type="primary"
          :disabled="tooFew"
          :loading="busy"
          @click="emit('lock')"
          >{{ t('resources.combo.union.lock') }}</NButton
        >
        <NButton v-else :loading="busy" @click="emit('open')">{{
          t('resources.combo.union.open')
        }}</NButton>
        <NButton
          v-if="step === 3"
          type="primary"
          :disabled="tooFew"
          :loading="busy"
          @click="emit('finalConfirm')"
          >{{ t('resources.combo.union.finalConfirm') }}</NButton
        >
      </template>
      <NButton
        v-else
        type="primary"
        :disabled="tooFew"
        :loading="busy"
        @click="emit('partnerConfirm')"
        >{{ t('resources.combo.union.partnerConfirm') }}</NButton
      >
    </div>
  </NCard>
</template>

<style scoped>
.union {
  display: grid;
}

.union :deep(.n-card-content) {
  display: grid;
  gap: var(--nw-sp-3);
}

.union__row,
.union__members,
.union__member,
.union__footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2);
}

.union__members {
  gap: var(--nw-sp-3);
}

.union__label {
  min-width: 72px;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.union__link {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 2px var(--nw-sp-2);
  border-radius: var(--nw-radius-sm);
  background: var(--nw-bg-strong);
  font-size: var(--nw-fs-xs);
}

.union__footer {
  justify-content: flex-end;
}

.union__alert {
  flex: 1;
}
</style>
