<script setup lang="ts">
/** 资源扩展项：畅玩计划、联机大厅专属项、先行版、坐骑召唤、modAPI 版本、皮肤体型（与网页端的顺序相同）。 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NFormItem, NRadio, NRadioGroup, NSelect } from 'naive-ui'
import { formatDate } from '../../../../../lib/date-format'
import { useEditorState } from '../../composables/use-editor-state'
import { bodyTypeOptions, modVersionOptions } from '../../model/options'
import { switchPriceType } from '../../model/price'
import FieldNote from '../shell/FieldNote.vue'
import YesNo from '../shell/YesNo.vue'
import AgreementDialog from './AgreementDialog.vue'
import LobbyFields from './LobbyFields.vue'

const { t } = useI18n()
const { env, form, vis, fieldProps } = useEditorState()
const item = env.item
const agreement = ref(false)

const months = computed(() =>
  [6, 12, 36, 0].map((value) => ({ value, label: t(`editor.resource.months.m${value}`) }))
)
/** 审核中、已通过或上过架，且已加入且未到期时，两项锁定。 */
const planLocked = computed(() => {
  if (!item?.playPlan) return false
  const used = ['reviewing', 'accept'].includes(item.status) || item.onlineTime !== null
  return used && (item.playPlanExpireAt === null || item.playPlanExpireAt > env.now)
})
const expireText = computed(() => {
  const at = item?.playPlanExpireAt
  if (!item?.playPlan || !at) return ''
  return t('editor.resource.planJoined', { time: formatDate(at) })
})

const cooldown = computed(() => {
  const until = env.ctx.user.eaCooldownUntil
  if (item || until === null || until <= env.now) return ''
  const minutes = Math.ceil((until - env.now) / 60_000)
  const [d, h, m] = [Math.floor(minutes / 1440), Math.floor((minutes % 1440) / 60), minutes % 60]
  return t('editor.resource.eaCooldown', { d, h, m })
})

/** 先行版不能定价，也不上传资源包。 */
function setEa(value: boolean): void {
  form.ea = value
  if (value) switchPriceType(form, 'free')
}

function setPlan(value: boolean): void {
  form.playPlan = value
  if (!value) form.playPlanMonths = null
}

const versions = computed(() => modVersionOptions(env))
const bodyTypes = computed(() => bodyTypeOptions(form, env))
const releaseNotice = computed(() => {
  const v = env.ctx.modVersion
  const pending = v.releaseAt !== null && env.now < v.releaseAt
  return pending && form.modVersion === v.releaseVersion ? v.notification : ''
})
</script>

<template>
  <template v-if="vis.playPlan">
    <NFormItem :label="t('editor.resource.playPlan')">
      <div class="stack">
        <YesNo :value="form.playPlan" :disabled="planLocked" @update:value="setPlan" />
        <span v-if="form.playPlan" class="note">
          {{ t('editor.resource.planAgreeBefore') }}
          <NButton text type="primary" size="small" @click="agreement = true">
            {{ t('editor.resource.planAgreement') }}
          </NButton>
        </span>
        <FieldNote :text="expireText" />
      </div>
    </NFormItem>
    <Transition name="nw-fade">
      <NFormItem
        v-if="form.playPlan"
        :label="t('editor.resource.planMonths')"
        required
        v-bind="fieldProps('playPlan')"
      >
        <NSelect v-model:value="form.playPlanMonths" :options="months" :disabled="planLocked" />
      </NFormItem>
    </Transition>
  </template>
  <LobbyFields />
  <NFormItem v-if="vis.ea">
    <template #label>{{ t('editor.resource.ea') }}</template>
    <div class="stack">
      <YesNo :value="form.ea" :disabled="Boolean(cooldown) && !form.ea" @update:value="setEa" />
      <FieldNote :text="cooldown" tone="error" />
    </div>
  </NFormItem>
  <NFormItem
    v-if="vis.mountCall"
    :label="t('editor.resource.mountCall')"
    required
    v-bind="fieldProps('mountCall')"
  >
    <YesNo
      v-model:value="form.mountCall"
      :labels="[t('editor.resource.enable'), t('editor.resource.disable')]"
    />
  </NFormItem>
  <NFormItem v-if="vis.modVersion" :label="t('editor.resource.modVersion')">
    <div class="stack">
      <NSelect v-model:value="form.modVersion" :options="versions" :style="{ width: '220px' }" />
      <FieldNote :text="releaseNotice" tone="error" />
    </div>
  </NFormItem>
  <NFormItem
    v-if="vis.bodyType"
    :label="t('editor.resource.bodyType')"
    required
    v-bind="fieldProps('bodyType')"
  >
    <NRadioGroup v-model:value="form.bodyType" class="body-type-group">
      <NRadio v-for="o in bodyTypes" :key="String(o.value)" :value="o.value">
        {{ o.label }}
      </NRadio>
    </NRadioGroup>
  </NFormItem>
  <AgreementDialog
    :show="agreement"
    :individual="env.ctx.user.individual"
    @close="agreement = false"
  />
</template>

<style scoped>
.stack {
  display: grid;
  gap: var(--nw-sp-1);
  width: 100%;
}

.note {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-2);
}

.body-type-group {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2) var(--nw-sp-4);
  align-items: center;
  max-width: 100%;
}
</style>
