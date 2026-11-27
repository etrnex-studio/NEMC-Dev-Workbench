<script setup lang="ts">
/**
 * 折扣：已有折扣显示为可关闭的标签“折扣: N% 折后价格 X 钻石”（限时折扣前加时段）；
 * “添加折扣”展开折扣输入（50–100）、折后价与活动时段。
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NDatePicker, NInputNumber, NTag, useMessage } from 'naive-ui'
import { Plus } from 'lucide-vue-next'
import { formatDate, startOfDay } from '../../../../../lib/date-format'
import { DISCOUNT_MAX, DISCOUNT_MIN, discountedPrice, meetsMinPrice, overlaps } from './combo-rules'
import type { TimeDiscount } from './combo-form'

const props = defineProps<{
  discounts: readonly TimeDiscount[]
  /** 限时折扣：可以有多项，必须选择时段；基础折扣最多一项。 */
  limited: boolean
  total: number
  minPrice: number
  readonly?: boolean
}>()
const emit = defineEmits<{ 'update:discounts': [value: TimeDiscount[]] }>()
const { t } = useI18n()
const message = useMessage()
const adding = ref(false)
const percent = ref<number | null>(DISCOUNT_MAX)
const period = ref<[number, number] | null>(null)

const canAdd = computed(() => !props.readonly && (props.limited || props.discounts.length === 0))
const preview = computed(() => discountedPrice(props.total, percent.value ?? 0))

function label(d: TimeDiscount): string {
  const tag = t('resources.combo.discount.tag', {
    percent: d.percent,
    price: discountedPrice(props.total, d.percent)
  })
  if (!props.limited) return tag
  return `${formatDate(d.beginAt, '.')}-${formatDate(d.endAt, '.')} ${tag}`
}

function problem(value: number, range: [number, number] | null): string | null {
  if (value < DISCOUNT_MIN || value > DISCOUNT_MAX) return t('resources.combo.discount.range')
  if (!meetsMinPrice(props.total, value, props.minPrice))
    return t('resources.combo.discount.minPrice', { n: props.minPrice })
  if (!props.limited) return null
  if (!range) return t('resources.combo.discount.needPeriod')
  const candidate = { beginAt: range[0], endAt: range[1] }
  return overlaps(props.discounts, candidate) ? t('resources.combo.discount.overlap') : null
}

function confirm(): void {
  const value = percent.value ?? 0
  // 结束取所选结束日 0 点 + 86399 秒
  const range: [number, number] | null = period.value
    ? [startOfDay(period.value[0]), startOfDay(period.value[1]) + 86_399_000]
    : null
  const error = problem(value, range)
  if (error) return void message.warning(error)
  const added = { percent: value, beginAt: range?.[0] ?? 0, endAt: range?.[1] ?? 0 }
  emit('update:discounts', [...props.discounts, added])
  adding.value = false
  period.value = null
}

function remove(index: number): void {
  emit(
    'update:discounts',
    props.discounts.filter((_, i) => i !== index)
  )
}
</script>

<template>
  <div class="discounts">
    <div class="discounts__tags">
      <NTag
        v-for="(d, i) in discounts"
        :key="`${d.percent}-${d.beginAt}-${i}`"
        :closable="!readonly"
        :bordered="false"
        type="success"
        class="nw-rise"
        :style="{ '--i': i }"
        @close="remove(i)"
        >{{ label(d) }}</NTag
      >
      <NButton v-if="canAdd && !adding" size="small" dashed @click="adding = true"
        ><Plus :size="14" />{{ t('resources.combo.discount.add') }}</NButton
      >
    </div>
    <Transition name="nw-fade">
      <div v-if="adding" class="discounts__form">
        <label>{{ t('resources.combo.discount.percent') }}</label>
        <NInputNumber
          v-model:value="percent"
          :min="DISCOUNT_MIN"
          :max="DISCOUNT_MAX"
          size="small"
        />
        <span class="discounts__after">{{ t('resources.combo.discount.after') }}{{ preview }}</span>
        <template v-if="limited">
          <label>{{ t('resources.combo.discount.period') }}</label>
          <NDatePicker v-model:value="period" type="daterange" size="small" clearable />
        </template>
        <NButton size="small" type="primary" @click="confirm">{{
          t('resources.common.confirm')
        }}</NButton>
        <NButton size="small" @click="adding = false">{{ t('resources.common.cancel') }}</NButton>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.discounts {
  display: grid;
  gap: var(--nw-sp-2);
}

.discounts__tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
}

.discounts__form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2);
  padding: var(--nw-sp-2) var(--nw-sp-3);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-strong);
}

.discounts__form label,
.discounts__after,
.discounts__tip {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}
</style>
