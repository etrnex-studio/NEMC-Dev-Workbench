<script setup lang="ts">
/** 骨骼装配设置中的 IK 链、全身求解（FBIK）、躯干随动与头部注视设置区块。 */
import { useI18n } from 'vue-i18n'
import { NButton, NSlider, NSwitch, NTag } from 'naive-ui'
import { Pin, RotateCcw } from 'lucide-vue-next'
import type * as eng from '@workbench/mc-model-anim-engine'
import HelpTip from '../../../../../components/base/HelpTip.vue'
import MarqueeText from '../../../../../components/base/MarqueeText.vue'
import type { CentralPoseResetScope } from '../composables/ik/ik-pose-reset'

withDefaults(
  defineProps<{
    readonly doc: eng.SceneDocument | null
    readonly rigMeta: eng.RigPhysicsMeta | null
    readonly hasActiveClip?: boolean
    readonly fbikMode: boolean
    readonly torsoFollow: boolean
    readonly torsoFollowStiffness: number
    readonly headLookAt: boolean
    readonly pinnedChainIds: ReadonlySet<string>
  }>(),
  { hasActiveClip: false }
)

const emit = defineEmits<{
  'update:fbikMode': [enabled: boolean]
  'update:torsoFollow': [value: boolean]
  'update:torsoFollowStiffness': [value: number]
  'update:headLookAt': [value: boolean]
  toggleChainPin: [chainId: string]
  'update:flexSplitWeights': [chainId: string, weights: readonly [number, number]]
  'update:boneLocked': [boneName: string, locked: boolean]
  resetCentralPose: [scope?: CentralPoseResetScope]
}>()

const { t } = useI18n()
const tr = (key: string): string => t(`studioEditor.modelAnim.tools.${key}`)
const fmtRatio = (v: number): string => v.toFixed(2)
const flexWeightOf = (ch: eng.RigIkChain): number => ch.flexSplitWeights?.[0] ?? 0.45
const flexWeightPair = (ch: eng.RigIkChain): string => {
  const w1 = flexWeightOf(ch)
  const w2 = ch.flexSplitWeights?.[1] ?? Math.max(0, 1 - w1)
  return `${w1.toFixed(2)}/${w2.toFixed(2)}`
}
function updateFlexWeight(chainId: string, raw: number): void {
  const w1 = Math.max(0.1, Math.min(0.9, Number(raw.toFixed(2))))
  emit('update:flexSplitWeights', chainId, [w1, Number((1 - w1).toFixed(2))])
}
</script>

<template>
  <section class="rig-ik-card">
    <div class="rig-ik-row">
      <span class="rig-ik-card__title">{{ tr('rigIkSectionTitle') }}</span>
      <div class="rig-ik-inline">
        <span class="rig-ik-lbl">{{ tr('rigFbikMode') }}</span>
        <NSwitch size="small" :value="fbikMode" @update:value="(v) => emit('update:fbikMode', v)" />
      </div>
    </div>
    <label class="rig-ik-row">
      <span class="rig-ik-inline rig-ik-switch-lbl">
        <MarqueeText :text="tr('rigTorsoFollow')" />
        <HelpTip :text="tr('rigTorsoFollowHelp')" />
      </span>
      <NSwitch
        size="small"
        class="rig-ik-shrink0"
        :disabled="!doc"
        :value="torsoFollow"
        @update:value="(v) => emit('update:torsoFollow', v)"
      />
    </label>
    <div class="rig-ik-slider">
      <span class="rig-ik-lbl" :title="tr('rigTorsoStiffness')">{{ tr('rigTorsoStiffness') }}</span>
      <NSlider
        :min="0"
        :max="1"
        :step="0.01"
        :format-tooltip="fmtRatio"
        :disabled="!doc || !torsoFollow"
        :value="torsoFollowStiffness"
        @update:value="(v) => emit('update:torsoFollowStiffness', Number(v))"
      />
      <span class="rig-ik-val">{{ torsoFollowStiffness.toFixed(2) }}</span>
    </div>
    <label class="rig-ik-row">
      <span class="rig-ik-inline rig-ik-switch-lbl">
        <MarqueeText :text="tr('rigHeadLookAt')" />
        <HelpTip :text="tr('rigHeadLookAtHelp')" />
      </span>
      <NSwitch
        size="small"
        class="rig-ik-shrink0"
        :disabled="!doc"
        :value="headLookAt"
        @update:value="(v) => emit('update:headLookAt', v)"
      />
    </label>
    <div class="rig-reset-bar">
      <div class="rig-reset-bar__top">
        <NButton
          size="small"
          secondary
          class="rig-reset-bar__main"
          :title="tr('rigResetCentralPoseHelp')"
          :disabled="!doc || !hasActiveClip"
          @click="emit('resetCentralPose', 'all_central')"
        >
          <template #icon><RotateCcw :size="12" /></template>
          <span class="rig-reset-bar__lbl">{{ tr('rigResetCentralPose') }}</span>
        </NButton>
        <HelpTip :text="tr('rigResetCentralPoseHelp')" />
      </div>
      <div class="rig-reset-bar__parts">
        <NButton
          v-for="part in [
            { scope: 'head' as const, key: 'rigResetHead' },
            { scope: 'torso' as const, key: 'rigResetTorso' },
            { scope: 'pelvis' as const, key: 'rigResetPelvis' }
          ]"
          :key="part.scope"
          size="small"
          quaternary
          class="rig-reset-bar__part"
          :disabled="!doc || !hasActiveClip"
          @click="emit('resetCentralPose', part.scope)"
        >
          {{ tr(part.key) }}
        </NButton>
      </div>
    </div>
    <div v-if="rigMeta && rigMeta.ikChains.length > 0" class="rig-ik-chains">
      <div v-for="ch in rigMeta.ikChains" :key="ch.id" class="rig-ik-chain-item">
        <div class="rig-ik-row rig-ik-chain">
          <MarqueeText class="rig-ik-chain__name" :text="ch.name" />
          <NTag size="small" :bordered="false" class="rig-ik-chain__eff">
            <MarqueeText :text="ch.effector" />
          </NTag>
          <NButton
            size="small"
            class="rig-ik-shrink0"
            :type="pinnedChainIds.has(ch.id) ? 'primary' : 'default'"
            :secondary="pinnedChainIds.has(ch.id)"
            :quaternary="!pinnedChainIds.has(ch.id)"
            @click="emit('toggleChainPin', ch.id)"
          >
            <template #icon><Pin :size="11" /></template>
            {{ pinnedChainIds.has(ch.id) ? tr('rigUnpinChain') : tr('rigPinChain') }}
          </NButton>
        </div>
        <div v-if="ch.flexSplitBone" class="rig-ik-flex">
          <NTag
            size="small"
            type="info"
            :bordered="false"
            class="rig-ik-shrink0"
            :title="`${tr('rigFlexSplitWeight')}: ${ch.flexSplitBone}`"
          >
            {{ tr('rigFlexSplitTag') }}
          </NTag>
          <NSlider
            :min="0.1"
            :max="0.9"
            :step="0.05"
            :format-tooltip="fmtRatio"
            :disabled="!doc"
            :value="flexWeightOf(ch)"
            @update:value="(v) => updateFlexWeight(ch.id, Number(v))"
          />
          <span class="rig-ik-val rig-ik-flex__val">{{ flexWeightPair(ch) }}</span>
        </div>
      </div>
    </div>
    <p v-else class="rig-ik-card__muted">{{ tr('rigNoChains') }}</p>
    <div v-if="rigMeta?.lockedBones && rigMeta.lockedBones.length > 0" class="rig-ik-locked">
      <span class="rig-ik-lbl rig-ik-locked__title">{{ tr('rigLockedBonesTitle') }}</span>
      <div class="rig-ik-locked__tags">
        <NTag
          v-for="bone in rigMeta.lockedBones"
          :key="bone"
          size="small"
          type="warning"
          closable
          :bordered="false"
          class="rig-ik-locked__tag"
          @close="emit('update:boneLocked', bone, false)"
        >
          <MarqueeText :text="bone" />
        </NTag>
      </div>
    </div>
  </section>
</template>

<style scoped>
.rig-ik-card,
.rig-ik-chains {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.rig-ik-card {
  background: var(--nw-bg-raised);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-sm);
  padding: var(--nw-sp-2) var(--nw-sp-3);
  gap: var(--nw-sp-2);
}
.rig-ik-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-width: 0;
  gap: var(--nw-sp-2);
  min-height: var(--nw-h-sm);
}
.rig-ik-inline {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-1);
  min-width: 0;
}
.rig-ik-switch-lbl {
  flex: 1;
}
.rig-ik-shrink0,
.rig-ik-switch-lbl :deep(.help-tip) {
  flex-shrink: 0;
}
.rig-ik-card__title {
  font-weight: 600;
  color: var(--nw-text-3);
}
.rig-ik-card__muted {
  margin: 0;
  color: var(--nw-text-3);
}
.rig-ik-lbl {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rig-ik-val {
  font-family: var(--nw-mono);
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.rig-ik-slider {
  display: grid;
  grid-template-columns: minmax(88px, 104px) minmax(0, 1fr) 40px;
  align-items: center;
  gap: var(--nw-sp-2);
  min-height: var(--nw-h-sm);
}
.rig-ik-chains,
.rig-ik-chain,
.rig-ik-chain-item {
  gap: var(--nw-sp-1);
}
.rig-ik-chain-item,
.rig-ik-locked {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.rig-ik-flex {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) 60px;
  align-items: center;
  gap: var(--nw-sp-2);
  padding: 2px var(--nw-sp-1);
  border-radius: var(--nw-radius-sm);
  background: var(--nw-bg-panel);
  min-width: 0;
}
.rig-ik-flex__val {
  font-size: var(--nw-fs-xs);
}
.rig-ik-locked {
  gap: var(--nw-sp-1);
  padding-top: var(--nw-sp-1);
  border-top: 1px solid var(--nw-border);
}
.rig-ik-locked__title {
  font-weight: 600;
  color: var(--nw-text-3);
}
.rig-ik-locked__tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-1);
  min-width: 0;
}
.rig-ik-locked__tag,
.rig-ik-locked__tag :deep(.n-tag__content) {
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
}
.rig-ik-locked__tag {
  font-family: var(--nw-mono);
}
.rig-ik-chain__name {
  flex: 1 1 56px;
  min-width: 0;
  color: var(--nw-text);
}
.rig-ik-chain__eff,
.rig-ik-chain__eff :deep(.n-tag__content) {
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
}
.rig-ik-chain__eff {
  flex: 0 1 auto;
  max-width: 120px;
  font-family: var(--nw-mono);
}
.rig-reset-bar {
  display: flex;
  flex-direction: column;
  gap: var(--nw-sp-1);
  padding: var(--nw-sp-1) var(--nw-sp-2);
  border-radius: var(--nw-radius-sm);
  background: var(--nw-bg-panel);
  border: 1px solid var(--nw-border);
  min-width: 0;
}
.rig-reset-bar__top {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-1);
  min-width: 0;
}
.rig-reset-bar__top :deep(.help-tip) {
  flex-shrink: 0;
}
.rig-reset-bar__main {
  flex: 1 1 auto;
  min-width: 0;
  justify-content: flex-start;
}
.rig-reset-bar__main :deep(.n-button__content) {
  min-width: 0;
  overflow: hidden;
}
.rig-reset-bar__lbl {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rig-reset-bar__parts {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-1);
  min-width: 0;
}
.rig-reset-bar__part {
  flex: 1 1 auto;
  min-width: 0;
}
</style>
