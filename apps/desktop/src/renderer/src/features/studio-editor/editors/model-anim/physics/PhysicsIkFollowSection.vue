<script setup lang="ts">
/** 物理面板中的双持 IK 跟随烘焙区块：在时间区间内逐帧求解肢体追踪参考骨局部偏移。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NInputNumber, NSelect, NSwitch, type SelectOption } from 'naive-ui'
import { Link2 } from 'lucide-vue-next'
import HelpTip from '../../../../../components/base/HelpTip.vue'
import { renderRigMarqueeLabel } from '../rig/rig-drawer-constants'
import type { PhysicsIkFollowChain, PhysicsSimConfig } from './physics-space-ops'

const props = withDefaults(
  defineProps<{
    readonly config: PhysicsSimConfig
    readonly boneOptions: readonly SelectOption[]
    readonly hasActiveClip: boolean
    readonly disabled: boolean
    readonly baking?: boolean
    readonly errorText?: string | null
  }>(),
  { baking: false, errorText: null }
)

const emit = defineEmits<{
  'update:config': [patch: Partial<PhysicsSimConfig>]
  bakeIkFollow: []
}>()

const { t } = useI18n()
const tp = (key: string): string => t(`studioEditor.modelAnim.physics.${key}`)

const chainOptions = computed<SelectOption[]>(() => [
  { label: tp('ikFollowChainArmL'), value: 'arm_l' },
  { label: tp('ikFollowChainArmR'), value: 'arm_r' },
  { label: tp('ikFollowChainLegL'), value: 'leg_l' },
  { label: tp('ikFollowChainLegR'), value: 'leg_r' }
])

function patchOffset(axis: 0 | 1 | 2, val: number | null): void {
  const next: [number, number, number] = [...props.config.ikFollowLocalOffset]
  next[axis] = Number(val ?? 0)
  emit('update:config', { ikFollowLocalOffset: next })
}
</script>

<template>
  <section class="phys-card">
    <div class="phys-row">
      <span class="phys-inline phys-title-wrap">
        <span class="phys-card__title" :title="tp('ikFollowSectionTitle')">{{
          tp('ikFollowSectionTitle')
        }}</span>
        <HelpTip :text="tp('ikFollowHelp')" />
      </span>
    </div>

    <div class="phys-field">
      <span class="phys-lbl" :title="tp('ikFollowChain')">{{ tp('ikFollowChain') }}</span>
      <NSelect
        size="small"
        :disabled="disabled"
        :value="config.ikFollowChain"
        :options="chainOptions"
        :consistent-menu-width="false"
        :render-label="renderRigMarqueeLabel"
        @update:value="(v) => emit('update:config', { ikFollowChain: v as PhysicsIkFollowChain })"
      />
    </div>

    <div class="phys-field">
      <span class="phys-lbl" :title="tp('ikFollowRefBone')">{{ tp('ikFollowRefBone') }}</span>
      <NSelect
        size="small"
        filterable
        clearable
        :disabled="disabled"
        :value="config.ikFollowRefBone || null"
        :options="[...boneOptions]"
        :placeholder="tp('ikFollowRefBonePlaceholder')"
        :consistent-menu-width="false"
        :render-label="renderRigMarqueeLabel"
        @update:value="(v) => emit('update:config', { ikFollowRefBone: v ? String(v) : '' })"
      />
    </div>

    <div class="phys-vec-row">
      <span class="phys-lbl">{{ tp('ikFollowLocalOffset') }}</span>
      <div class="phys-vec3">
        <NInputNumber
          v-for="ax in [0, 1, 2] as const"
          :key="ax"
          size="small"
          :step="0.5"
          :show-button="false"
          :disabled="disabled"
          :value="config.ikFollowLocalOffset[ax]"
          @update:value="(v) => patchOffset(ax, v)"
        />
      </div>
    </div>

    <div class="phys-grid2">
      <label class="phys-num-col">
        <span class="phys-lbl">{{ tp('rangeStart') }}</span>
        <NInputNumber
          size="small"
          :min="0"
          :max="600"
          :step="0.05"
          :disabled="disabled"
          :value="config.ikFollowStart"
          @update:value="(v) => emit('update:config', { ikFollowStart: Number(v ?? 0) })"
        />
      </label>
      <label class="phys-num-col">
        <span class="phys-lbl">{{ tp('rangeEnd') }}</span>
        <NInputNumber
          size="small"
          :min="0"
          :max="600"
          :step="0.05"
          :disabled="disabled"
          :value="config.ikFollowEnd"
          @update:value="(v) => emit('update:config', { ikFollowEnd: Number(v ?? 1) })"
        />
      </label>
    </div>

    <label class="phys-row">
      <span class="phys-lbl">{{ tp('ikFollowLockTorso') }}</span>
      <NSwitch
        size="small"
        :disabled="disabled"
        :value="config.ikFollowLockTorso"
        @update:value="(v) => emit('update:config', { ikFollowLockTorso: v })"
      />
    </label>

    <p v-if="errorText" class="phys-err">{{ errorText }}</p>

    <NButton
      size="small"
      secondary
      :loading="baking"
      :disabled="disabled || !hasActiveClip || !config.ikFollowRefBone || baking"
      @click="emit('bakeIkFollow')"
    >
      <template #icon><Link2 :size="12" /></template>
      {{ tp('bakeIkFollowBtn') }}
    </NButton>
  </section>
</template>

<style scoped>
.phys-card,
.phys-vec-row,
.phys-num-col {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.phys-card {
  background: var(--nw-bg-raised);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-sm);
  padding: var(--nw-sp-2) var(--nw-sp-3);
  gap: var(--nw-sp-2);
}
.phys-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-width: 0;
  min-height: var(--nw-h-sm);
  gap: var(--nw-sp-2);
}
.phys-inline {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-1);
  min-width: 0;
}
.phys-title-wrap {
  flex: 1 1 auto;
}
.phys-title-wrap :deep(.help-tip) {
  flex-shrink: 0;
}
.phys-card__title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
  color: var(--nw-text-3);
}
.phys-field {
  display: grid;
  grid-template-columns: 80px minmax(0, 1fr);
  align-items: center;
  gap: var(--nw-sp-2);
}
.phys-grid2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--nw-sp-2);
}
.phys-num-col {
  gap: 2px;
}
.phys-vec-row {
  gap: 3px;
}
.phys-vec3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--nw-sp-1);
}
.phys-lbl {
  color: var(--nw-text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.phys-err {
  margin: 0;
  color: var(--nw-error);
  overflow-wrap: anywhere;
}
</style>
