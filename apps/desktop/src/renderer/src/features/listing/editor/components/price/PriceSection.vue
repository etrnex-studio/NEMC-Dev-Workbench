<script setup lang="ts">
/** 资源定价：类型与禁用规则、档位或价格、渠道价、折扣；前置模组与先行版不定价。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NForm, NFormItem, NRadio, NRadioGroup } from 'naive-ui'
import { useEditorState } from '../../composables/use-editor-state'
import { priceTypeOptions, switchPriceType } from '../../model/price'
import { PRI } from '../../model/visibility'
import FieldNote from '../shell/FieldNote.vue'
import DiscountEditor from './DiscountEditor.vue'
import PriceInputs from './PriceInputs.vue'

const { t } = useI18n()
const { env, form, fieldProps } = useEditorState()
const user = env.ctx.user

const prerequisite = computed(() => form.priType === PRI.prerequisite)
const options = computed(() =>
  priceTypeOptions(form, env, {
    unrestricted: t('editor.price.unrestricted'),
    point: t('editor.price.point')
  })
)
// 官方账号的绿宝石也可以打折
const discountable = computed(
  () =>
    form.priceType === 'diamond' ||
    form.priceType === 'unrestricted_diamond' ||
    (user.official && form.priceType === 'point')
)
</script>

<template>
  <p v-if="prerequisite" class="muted">{{ t('editor.price.prerequisite') }}</p>
  <NForm v-else label-placement="left" label-width="180" size="small" class="form">
    <NFormItem :label="t('editor.price.type')" required v-bind="fieldProps('priceType')">
      <strong v-if="form.ea" class="ea">{{ t('editor.price.eaFree') }}</strong>
      <div v-else class="stack">
        <NRadioGroup
          :value="form.priceType"
          @update:value="(v: string) => switchPriceType(form, v)"
        >
          <NRadio v-for="o in options" :key="o.value" :value="o.value" :disabled="o.disabled">
            {{ o.label }}
          </NRadio>
        </NRadioGroup>
        <FieldNote v-if="!user.cardBound" :text="t('editor.price.noCard')" tone="warning" />
        <FieldNote
          v-if="user.realnamePending && !env.item"
          :text="t('editor.price.realnamePending')"
          tone="warning"
        />
        <FieldNote
          v-if="env.item?.discountActivityStatus === 'accept'"
          :text="t('editor.price.activityLocked')"
          tone="warning"
        />
      </div>
    </NFormItem>
    <PriceInputs v-if="!form.ea" />
    <Transition name="nw-fade">
      <NFormItem v-if="discountable && !form.ea" :label="t('editor.price.discount')">
        <DiscountEditor />
      </NFormItem>
    </Transition>
  </NForm>
</template>

<style scoped>
.stack {
  display: grid;
  gap: var(--nw-sp-1);
}

.ea {
  font-weight: 600;
}

.muted {
  margin: 0;
  color: var(--nw-text-3);
}
</style>
