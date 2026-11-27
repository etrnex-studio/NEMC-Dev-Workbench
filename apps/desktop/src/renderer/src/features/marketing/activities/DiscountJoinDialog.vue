<script setup lang="ts">
/** 折扣特卖报名：折扣限定在分组允许的区间内，折后价低于最低价时提醒。 */
import { computed, reactive, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NButton,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NRadio,
  NRadioGroup,
  NSelect
} from 'naive-ui'
import type { ActivityCandidate, DiscountActivityView } from '../../../../../shared/dto/marketing'
import { useRequest } from '../../../composables/use-request'
import { activitiesApi, discounted } from './activities-api'
import AppDialog from '../../../components/base/AppDialog.vue'

type Group = DiscountActivityView['groups'][number]
const props = defineProps<{
  target: {
    activity: DiscountActivityView
    group: Group
    items: readonly ActivityCandidate[]
  } | null
}>()
const emit = defineEmits<{ close: []; done: [] }>()
const { t } = useI18n()
const { run } = useRequest()
const form = reactive({
  discount: 100,
  inPartition: false,
  partitionId: null as string | null,
  intro: ''
})

const group = computed(() => props.target?.group)
const single = computed(() =>
  props.target?.items.length === 1 ? props.target.items[0] : undefined
)
// 网页端标题为“活动类型 + 报名”
const title = computed(() =>
  t('marketing.discount.joinTitleOf', {
    type: t(`marketing.discount.types.${props.target?.activity.type ?? 'unknown'}`)
  })
)
const partitionOptions = computed(() =>
  (props.target?.activity.partitions ?? []).map((p) => ({ label: p.name, value: p.id }))
)
const belowMin = computed(() => {
  const g = group.value
  return g
    ? (props.target?.items ?? []).filter((i) => discounted(i.price, form.discount) < g.minPrice)
    : []
})
const valid = computed(() => {
  const g = group.value
  return (
    Boolean(g) &&
    form.discount >= (g?.minDiscount ?? 1) &&
    form.discount <= (g?.maxDiscount ?? 100) &&
    (!form.inPartition || Boolean(form.partitionId))
  )
})

async function submit(): Promise<void> {
  const target = props.target
  if (!target || !valid.value) return
  const input = {
    activityId: target.activity.id,
    moduleId: target.group.moduleId,
    itemIds: target.items.map((i) => i.itemId),
    discount: form.discount,
    partitionId: form.inPartition ? (form.partitionId ?? '') : '',
    intro: form.intro.trim()
  }
  if (
    (await run(() => activitiesApi.joinDiscount(input), t('marketing.discount.joined'))) !==
    undefined
  )
    emit('done')
}

watch(
  () => props.target,
  (target) =>
    target &&
    Object.assign(form, {
      discount: target.group.maxDiscount,
      inPartition: false,
      partitionId: null,
      intro: ''
    })
)
</script>

<template>
  <AppDialog :show="target !== null" :title="title" size="md" @close="emit('close')">
    <NForm
      v-if="target && group"
      label-placement="left"
      label-width="130"
      size="small"
      :show-feedback="false"
      class="form"
    >
      <p v-if="target.items.length > 1" class="lead">
        {{ t('marketing.discount.multiLead', { n: target.items.length }) }}
      </p>
      <template v-else-if="single">
        <NFormItem :label="t('marketing.discount.itemName')">{{ single.itemName }}</NFormItem>
        <NFormItem :label="t('marketing.discount.itemId')">{{ single.itemId }}</NFormItem>
      </template>
      <NFormItem :label="t('marketing.discount.discount')" required>
        <div class="items">
          <NInputNumber
            v-model:value="form.discount"
            :min="group.minDiscount"
            :max="group.maxDiscount"
            :precision="0"
          />
          <span v-if="single">{{
            t('marketing.discount.afterPrice', { price: discounted(single.price, form.discount) })
          }}</span>
          <span v-if="belowMin.length" class="warn">{{
            t('marketing.discount.minPriceWarn', { price: group.minPrice })
          }}</span>
        </div>
      </NFormItem>
      <NFormItem :label="t('marketing.discount.partition')">
        <div class="items">
          <NRadioGroup v-model:value="form.inPartition">
            <NRadio :value="false">{{ t('marketing.discount.no') }}</NRadio>
            <NRadio :value="true">{{ t('marketing.discount.yes') }}</NRadio>
          </NRadioGroup>
          <NSelect
            v-if="form.inPartition"
            v-model:value="form.partitionId"
            :options="partitionOptions"
            :placeholder="t('marketing.discount.pickPartition')"
          />
        </div>
      </NFormItem>
      <NFormItem :label="t('marketing.discount.intro')">
        <NInput
          v-model:value="form.intro"
          type="textarea"
          :maxlength="200"
          show-count
          :autosize="{ minRows: 3, maxRows: 5 }"
        />
      </NFormItem>
    </NForm>
    <template #action>
      <div class="actions">
        <NButton @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" :disabled="!valid" @click="submit">{{
          t('marketing.discount.confirmJoin')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.items {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-3);
  width: 100%;
}

.items .warn {
  color: var(--nw-warning);
}

.form {
  display: grid;
  gap: var(--nw-sp-3);
}

.lead {
  margin: 0;
  color: var(--nw-text-2);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
