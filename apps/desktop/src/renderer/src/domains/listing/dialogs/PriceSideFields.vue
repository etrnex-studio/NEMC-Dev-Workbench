<script setup lang="ts">
/** 档位版定价调整的一栏（官方平台或渠道平台）：原定价、只读的定价类型、当前价格与定价档位。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NFormItem, NInputNumber, NRadio, NSelect } from 'naive-ui'
import type { ListingPriceRank } from '../../../../../shared/dto/listing'
import { POINT_RANGE, rankOptions, roundTen } from '../price-rules'

const props = defineProps<{
  labels: { original: string; current: string; rank: string }
  type: 'diamond' | 'point'
  original: number
  ranks: readonly ListingPriceRank[]
  currentRank: number
}>()
const price = defineModel<number | null>('price', { required: true })
const rank = defineModel<number | null>('rank', { required: true })
const { t } = useI18n()
const diamond = computed(() => props.type === 'diamond')

const options = computed(() =>
  rankOptions(props.ranks, props.currentRank).map((o) => ({
    value: o.value,
    label: t('listing.dialogs.price.rankOption', { n: o.n, price: o.price })
  }))
)

function pickRank(value: number | null): void {
  rank.value = value
  const picked = value === null ? undefined : props.ranks[value]
  if (picked) price.value = picked.price
}

function roundPrice(): void {
  if (price.value !== null) price.value = roundTen(price.value)
}
</script>

<template>
  <div class="side">
    <NFormItem :label="labels.original" label-placement="left" :show-feedback="false">
      <span>{{ t(`listing.dialogs.price.amount.${type}`, { n: original }) }}</span>
    </NFormItem>
    <NFormItem
      :label="t('listing.dialogs.price.priceType')"
      label-placement="left"
      :show-feedback="false"
    >
      <NRadio checked>{{ t(`listing.dialogs.price.${type}`) }}</NRadio>
    </NFormItem>
    <NFormItem :label="labels.current" label-placement="left" :show-feedback="false">
      <NInputNumber
        v-model:value="price"
        :disabled="diamond"
        :min="diamond ? 0 : POINT_RANGE.min"
        :max="diamond ? undefined : POINT_RANGE.max"
        :step="10"
        @blur="roundPrice"
      />
    </NFormItem>
    <NFormItem v-if="diamond" :label="labels.rank" label-placement="left" :show-feedback="false">
      <NSelect
        :value="rank"
        :options="options"
        :placeholder="t('listing.dialogs.price.select')"
        @update:value="pickRank"
      />
    </NFormItem>
  </div>
</template>

<style scoped>
.side {
  display: grid;
  gap: var(--nw-sp-2);
  min-width: 0;
}
</style>
