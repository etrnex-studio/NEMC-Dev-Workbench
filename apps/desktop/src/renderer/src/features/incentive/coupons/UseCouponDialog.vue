<script setup lang="ts">
/** 使用作品推广券：选周六开始的推广周期、推广作品与推广券；提交前确认“券会被消耗、不能撤销”。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NButton,
  NDataTable,
  NDatePicker,
  NForm,
  NFormItem,
  NSelect,
  useDialog,
  type DataTableColumns
} from 'naive-ui'
import type { PromotionCoupon } from '../../../../../shared/dto/incentive'
import AppDialog from '../../../components/base/AppDialog.vue'
import { tableScrollX } from '../../../components/base/table-width'
import { useLoader, useRequest } from '../../../composables/use-request'
import { formatDate } from '../../../lib/date-format'
import { incentiveApi } from '../incentive-api'
import { isStartAllowed } from './coupon-rules'
import { useCouponForm } from './use-coupon-form'

const props = defineProps<{ show: boolean }>()
const emit = defineEmits<{ close: []; done: [] }>()
const { t } = useI18n()
const dialog = useDialog()
const { run } = useRequest()
const context = useLoader(() => incentiveApi.useContext())
const form = useCouponForm()
const { startAt, itemId, couponIds, range, errors, candidates } = form
const sending = ref(false)

const typeName = (type: string): string =>
  type === 'month' ? t('incentive.coupons.types.month') : type

const columns = computed<DataTableColumns<PromotionCoupon>>(() => [
  { type: 'selection' },
  {
    title: t('incentive.useCoupon.type'),
    key: 'type',
    minWidth: 140,
    render: (r) => typeName(r.type)
  },
  {
    title: t('incentive.useCoupon.expire'),
    key: 'expireAt',
    minWidth: 140,
    sorter: (a, b) => (a.expireAt ?? 0) - (b.expireAt ?? 0),
    render: (r) => formatDate(r.expireAt)
  }
])

const disabledDate = (ts: number): boolean => !isStartAllowed(ts, Date.now())

function submit(): void {
  const checked = form.validate()
  if (!checked) return
  const r = range.value
  dialog.warning({
    title: t('incentive.useCoupon.confirmTitle'),
    content: t('incentive.useCoupon.confirmContent', {
      n: checked.request.couponIds.length,
      item: checked.itemName,
      from: r?.from ?? '',
      to: r?.to ?? ''
    }),
    positiveText: t('incentive.useCoupon.submit'),
    negativeText: t('incentive.useCoupon.cancel'),
    onPositiveClick: async () => {
      sending.value = true
      const done = await run(
        () => incentiveApi.useCoupons(checked.request),
        t('incentive.useCoupon.success')
      )
      sending.value = false
      if (done !== undefined) emit('done')
    }
  })
}

watch(
  () => props.show,
  (show) => {
    if (!show) return
    form.reset()
    void context.load()
  }
)
</script>

<template>
  <AppDialog
    :show="show"
    :title="t('incentive.useCoupon.title')"
    size="lg"
    :mask-closable="false"
    @close="emit('close')"
  >
    <NForm label-placement="left" label-width="auto" :show-require-mark="true">
      <NFormItem
        :label="t('incentive.useCoupon.period')"
        :validation-status="errors.start ? 'error' : undefined"
        :feedback="errors.start || (range ? t('incentive.useCoupon.periodRange', range) : '')"
      >
        <NDatePicker
          v-model:value="startAt"
          type="date"
          :is-date-disabled="disabledDate"
          :placeholder="t('incentive.useCoupon.periodPlaceholder')"
        />
      </NFormItem>
      <NFormItem
        :label="t('incentive.useCoupon.item')"
        :validation-status="errors.item ? 'error' : undefined"
        :feedback="errors.item"
      >
        <NSelect
          v-model:value="itemId"
          :options="candidates.options.value"
          :loading="candidates.searching.value"
          :placeholder="t('incentive.useCoupon.itemPlaceholder')"
          filterable
          remote
          clearable
          @search="candidates.search"
        />
      </NFormItem>
      <NFormItem
        :label="t('incentive.useCoupon.coupons')"
        :validation-status="errors.coupons ? 'error' : undefined"
        :feedback="errors.coupons"
      >
        <NDataTable
          v-model:checked-row-keys="couponIds"
          size="small"
          :columns="columns"
          :data="[...(context.data.value?.coupons ?? [])]"
          :loading="context.loading.value"
          :row-key="(r: PromotionCoupon) => r.id"
          :max-height="240"
          :scroll-x="tableScrollX(columns)"
        />
      </NFormItem>
    </NForm>
    <template #action>
      <div class="actions">
        <NButton @click="emit('close')">{{ t('incentive.useCoupon.cancel') }}</NButton>
        <NButton type="primary" :loading="sending" @click="submit">{{
          t('incentive.useCoupon.submit')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
