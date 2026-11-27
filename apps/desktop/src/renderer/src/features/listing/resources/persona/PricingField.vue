<script setup lang="ts">
/**
 * 定价控件：定价类型（去掉承接礼包）与价格；当前为绿宝石时插入禁用的“绿宝石”，
 * 平台未关闭绿宝石时整个控件禁用。失焦时价格向下取整到步长的倍数。
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NInputNumber, NRadio, NRadioGroup } from 'naive-ui'
import type { ResourcePriceType } from '../../../../../../shared/dto/resources'
import { priceTypeTitle } from './persona-format'

const props = defineProps<{
  types: readonly ResourcePriceType[]
  emeraldClosed: boolean
  disabled?: boolean
}>()
const priceType = defineModel<string>('priceType', { required: true })
const price = defineModel<number>('price', { required: true })
const i18n = useI18n()

const FALLBACK: readonly ResourcePriceType[] = ['diamond', 'free'].map((id) => ({
  id,
  title: '',
  min: 0,
  max: 99_999,
  step: 1
}))
const POINT: ResourcePriceType = { id: 'point', title: '', min: 10, max: 5000, step: 10 }

const options = computed(() => {
  const base = (props.types.length ? props.types : FALLBACK).filter((p) => p.id !== 'gift')
  const list = base.filter((p) => p.id !== 'point')
  return priceType.value === 'point' ? [...list, base.find((p) => p.id === 'point') ?? POINT] : list
})
const locked = computed(
  () => props.disabled || (priceType.value === 'point' && !props.emeraldClosed)
)
const current = computed(() => options.value.find((p) => p.id === priceType.value))
const title = (p: ResourcePriceType) => priceTypeTitle(props.types, p.id, i18n)

function normalize(): void {
  const type = current.value
  if (!type) return
  const step = type.step || 1
  const clamped = Math.min(Math.max(price.value || 0, type.min), type.max)
  price.value = Math.floor(clamped / step) * step
}
</script>

<template>
  <div class="pricing">
    <NRadioGroup v-model:value="priceType" :disabled="locked" @update:value="normalize">
      <NRadio
        v-for="p in options"
        :key="p.id"
        :value="p.id"
        :label="title(p)"
        :disabled="p.id === 'point'"
      />
    </NRadioGroup>
    <NInputNumber
      :value="price"
      size="small"
      :disabled="locked || !current"
      :min="current?.min ?? 0"
      :max="current?.max ?? 99999"
      :step="current?.step ?? 1"
      class="pricing__input"
      @update:value="(v: number | null) => (price = v ?? 0)"
      @blur="normalize"
    />
  </div>
</template>

<style scoped>
.pricing {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-3);
  flex-wrap: wrap;
}

.pricing__input {
  width: 160px;
}
</style>
