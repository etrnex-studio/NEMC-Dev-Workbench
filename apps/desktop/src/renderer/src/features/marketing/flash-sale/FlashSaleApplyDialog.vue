<script setup lang="ts">
/** 周末秒杀申请：从这一周可申请的日期中选择，按模组 ID 精确查找手机版作品，校验后选择数量。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NForm, NFormItem, NInputNumber, NSelect, NSpin, NTag, useDialog } from 'naive-ui'
import type { FlashSaleCalendar, FlashSaleItemCheck } from '../../../../../shared/dto/marketing'
import { useRequest } from '../../../composables/use-request'
import DeveloperItemSelect from '../../../domains/listing/components/DeveloperItemSelect.vue'
import { parseYmd } from '../format'
import { flashSaleApi } from './flash-sale-api'
import AppDialog from '../../../components/base/AppDialog.vue'

const props = defineProps<{ rules: FlashSaleCalendar['rules']; days: string[] | null }>()
const emit = defineEmits<{ close: []; done: [] }>()
const { t } = useI18n()
const dialog = useDialog()
const { run } = useRequest()

const selectedDate = ref<string | null>(null)
const itemId = ref('')
const check = ref<FlashSaleItemCheck | null>(null)
const checking = ref(false)
const quantity = ref(1000)
let lookupToken = 0

const dateOptions = computed(() =>
  (props.days ?? []).map((d) => ({ label: parseYmd(d).label, value: d }))
)
const eligible = computed(() => check.value !== null && check.value.ineligibility === null)
const complete = computed(() => Boolean(selectedDate.value) && eligible.value)

watch(itemId, async (value) => {
  const current = ++lookupToken
  check.value = null
  const trimmed = value.trim()
  if (!/^\d+$/.test(trimmed)) {
    checking.value = false
    return
  }
  checking.value = true
  try {
    const found = (await run(() => flashSaleApi.findItem(trimmed))) ?? null
    if (current === lookupToken) check.value = found
  } finally {
    if (current === lookupToken) checking.value = false
  }
})

watch(
  () => props.days,
  (days) => {
    if (!days) return
    selectedDate.value = days[0] ?? null
    itemId.value = ''
    quantity.value = props.rules.minQuantity
  }
)

/** 申请会改变平台状态，按工作台规则先确认（网页端直接提交）。 */
function submit(): void {
  const d = selectedDate.value
  const item = check.value?.item
  if (!d || !item) return
  dialog.warning({
    title: t('marketing.flashSale.confirmTitle'),
    content: t('marketing.flashSale.confirm', {
      name: item.itemName,
      date: parseYmd(d).label,
      quantity: quantity.value,
      price: props.rules.salePrice
    }),
    positiveText: t('marketing.common.confirm'),
    negativeText: t('common.cancel'),
    onPositiveClick: async () => {
      const applied = await run(
        () => flashSaleApi.apply(item.itemId, d, quantity.value),
        t('marketing.flashSale.applied')
      )
      if (applied !== undefined) emit('done')
    }
  })
}
</script>

<template>
  <AppDialog
    :show="days !== null"
    :title="t('marketing.flashSale.applyTitle')"
    size="md"
    @close="emit('close')"
  >
    <NForm
      label-placement="left"
      label-width="130"
      size="small"
      :show-feedback="false"
      class="form"
    >
      <NFormItem :label="t('marketing.flashSale.date')" required>
        <NSelect
          v-model:value="selectedDate"
          :options="dateOptions"
          :placeholder="t('marketing.flashSale.datePlaceholder')"
        />
      </NFormItem>
      <NFormItem :label="t('marketing.flashSale.itemId')" required>
        <DeveloperItemSelect
          v-model="itemId"
          :placeholder="t('marketing.flashSale.itemIdPlaceholder')"
        />
      </NFormItem>
      <NFormItem :label="t('marketing.flashSale.item')">
        <NSpin v-if="checking" size="small" />
        <div v-else-if="check" class="item">
          <div class="item__cover">
            <img v-if="check.item.coverUrl" :src="check.item.coverUrl" alt="" />
          </div>
          <div class="item__text">
            <b>{{ check.item.itemName }}</b>
            <span>{{ t('marketing.flashSale.originalPrice', { price: check.item.price }) }}</span>
            <NTag v-if="check.ineligibility" type="error" size="small" :bordered="false">{{
              t(`marketing.flashSale.ineligible.${check.ineligibility}`)
            }}</NTag>
          </div>
        </div>
        <span v-else class="muted">{{ t('marketing.flashSale.noItem') }}</span>
      </NFormItem>
      <template v-if="eligible">
        <NFormItem :label="t('marketing.flashSale.salePrice')">{{
          t('marketing.flashSale.diamonds', { price: rules.salePrice })
        }}</NFormItem>
        <NFormItem :label="t('marketing.flashSale.quantity')" required>
          <NInputNumber
            v-model:value="quantity"
            :min="rules.minQuantity"
            :max="rules.maxQuantity"
            :step="rules.quantityStep"
            :precision="0"
            class="quantity"
          />
        </NFormItem>
      </template>
    </NForm>
    <template #action>
      <div class="actions">
        <NButton type="primary" :disabled="!complete" @click="submit">{{
          t('marketing.flashSale.apply')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.form {
  display: grid;
  gap: var(--nw-sp-3);
}

.item {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-3);
}

.item__cover {
  width: 64px;
  height: 64px;
  overflow: hidden;
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-strong);
}

.item__cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.item__text {
  display: grid;
  gap: 2px;
  justify-items: start;
}

.item__text span {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.muted {
  color: var(--nw-text-3);
}

.quantity {
  width: 50%;
}

.actions {
  display: flex;
  justify-content: flex-end;
}
</style>
