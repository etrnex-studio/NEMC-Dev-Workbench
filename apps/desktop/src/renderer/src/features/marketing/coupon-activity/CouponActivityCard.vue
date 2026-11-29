<script setup lang="ts">
/** 一个折扣券活动：生效时间、折扣区间、生效对象、参与模组；未参与时勾选“我要参与”后才能提交。 */
import { computed, h, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NButton,
  NCard,
  NCheckbox,
  NDataTable,
  NInputNumber,
  NTag,
  type DataTableColumns
} from 'naive-ui'
import type {
  CouponActivityItemView,
  CouponActivityView
} from '../../../../../shared/dto/incentive'
import { tableScrollX } from '../../../components/base/table-width'
import { formatDate } from '../../../lib/date-format'

const props = defineProps<{ activity: CouponActivityView }>()
const emit = defineEmits<{ submit: [discount: number] }>()
const { t } = useI18n()
const agree = ref(false)
const discount = ref<number | null>(props.activity.minDiscount)
watch(
  () => [props.activity.id, props.activity.minDiscount] as const,
  ([id, min], [prevId]) => {
    if (id !== prevId) {
      agree.value = false
      discount.value = min
      return
    }
    if (discount.value === null || discount.value < min) discount.value = min
  }
)

const dotDate = (ms: number | null): string => formatDate(ms, '.')

const EFFECTS = ['all', 'vip', 'fans'] as const
const effect = computed(() => {
  const key = EFFECTS.find((e) => e === props.activity.effectType)
  return key ? t(`incentive.couponActivity.effects.${key}`) : props.activity.effectType
})

/** 已提交：审核中、未能参与，通过后按开始时间区分即将生效与已生效。 */
const applied = computed(() => {
  const a = props.activity
  if (!a.apply) return null
  if (a.apply.status === 'reviewing') return { key: 'reviewing', type: 'info' } as const
  if (a.apply.status === 'reject') return { key: 'reject', type: 'error' } as const
  return Date.now() < (a.beginAt ?? 0)
    ? ({ key: 'upcoming', type: 'warning' } as const)
    : ({ key: 'active', type: 'success' } as const)
})

const columns = computed<DataTableColumns<CouponActivityItemView>>(() => [
  { title: t('incentive.couponActivity.columns.name'), key: 'itemName', minWidth: 140 },
  { title: t('incentive.couponActivity.columns.id'), key: 'itemId', minWidth: 150 },
  { title: t('incentive.couponActivity.columns.type'), key: 'typeName', minWidth: 100 },
  {
    title: t('incentive.couponActivity.columns.subType'),
    key: 'subTypeName',
    minWidth: 100,
    render: (r) => h('span', r.subTypeName || '-')
  }
])

// 网页端未改动输入框时按最低折扣提交
const submit = (): void => emit('submit', discount.value ?? props.activity.minDiscount)
</script>

<template>
  <NCard size="small" class="activity">
    <div class="activity__head">
      <b>{{ activity.name }}</b>
      <NTag v-if="applied" size="small" :bordered="false" :type="applied.type">{{
        t(`incentive.couponActivity.applied.${applied.key}`)
      }}</NTag>
    </div>
    <p v-if="activity.instruction" class="activity__text">{{ activity.instruction }}</p>
    <dl class="activity__rows">
      <dt>{{ t('incentive.couponActivity.period') }}</dt>
      <dd>{{ `${dotDate(activity.beginAt)} - ${dotDate(activity.endAt)}` }}</dd>
      <dt>
        {{
          t('incentive.couponActivity.range', {
            min: activity.minDiscount,
            max: activity.maxDiscount
          })
        }}
      </dt>
      <dd>
        <span v-if="activity.apply">{{ activity.apply.discount }}</span>
        <NInputNumber
          v-else
          v-model:value="discount"
          size="small"
          :show-button="false"
          :precision="1"
          :min="activity.minDiscount"
          :max="activity.maxDiscount"
          class="activity__input"
        />
      </dd>
      <dt>{{ t('incentive.couponActivity.effect') }}</dt>
      <dd>{{ effect }}</dd>
      <dt>{{ t('incentive.couponActivity.currency') }}</dt>
      <dd>{{ t('incentive.couponActivity.diamond') }}</dd>
      <dt>{{ t('incentive.couponActivity.items') }}</dt>
      <dd>{{ activity.items.length ? '' : t('incentive.couponActivity.allItems') }}</dd>
    </dl>
    <NDataTable
      v-if="activity.items.length"
      size="small"
      :columns="columns"
      :data="[...activity.items]"
      :row-key="(r: CouponActivityItemView) => r.itemId"
      :scroll-x="tableScrollX(columns)"
    />
    <div v-if="!activity.apply" class="activity__join">
      <NCheckbox v-model:checked="agree">{{ t('incentive.couponActivity.agree') }}</NCheckbox>
      <NButton type="primary" :disabled="!agree" @click="submit">{{
        t('incentive.couponActivity.submit')
      }}</NButton>
    </div>
  </NCard>
</template>

<style scoped>
.activity__head {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  font-size: var(--nw-fs-md);
}

.activity__text {
  margin: var(--nw-sp-2) 0 0;
  white-space: pre-wrap;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.activity__rows {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  align-items: center;
  gap: var(--nw-sp-2) var(--nw-sp-4);
  margin: var(--nw-sp-3) 0;
}

.activity__rows dt {
  color: var(--nw-text-3);
}

.activity__rows dd {
  margin: 0;
}

.activity__input {
  max-width: 160px;
}

.activity__join {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
  margin-top: var(--nw-sp-3);
}
</style>
