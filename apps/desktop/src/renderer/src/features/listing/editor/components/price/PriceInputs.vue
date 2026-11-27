<script setup lang="ts">
/** 价格与档位：档位模式下钻石只能选档位（价格只读）；开通渠道时左右两栏分别填写官方与渠道。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NFormItem, NInputNumber, NSelect } from 'naive-ui'
import { useEditorState } from '../../composables/use-editor-state'
import { rankOptions, selectedRank } from '../../model/options'
import { hasChannelPrice, isPaid, priceReadOnly, roundPrice } from '../../model/price'
import FieldNote from '../shell/FieldNote.vue'

const { t } = useI18n()
const { env, form, fieldProps } = useEditorState()

const paid = computed(() => isPaid(form.priceType))
const readOnly = computed(() => priceReadOnly(form, env))
const channel = computed(() => hasChannelPrice(form, env))
const ranks = computed(() =>
  rankOptions(env).map((r) => ({
    value: r.value,
    label: t('editor.price.rankOption', { order: r.order, price: r.price })
  }))
)
const lower = computed(() => channel.value && form.channelPrice < form.price)

function pickRank(rank: number): void {
  form.priceRank = rank
  form.price = selectedRank(env, rank)?.price ?? form.price
}

function pickChannelRank(rank: number): void {
  form.channelPriceRank = rank
  form.channelPrice = selectedRank(env, rank)?.price ?? form.channelPrice
}

const blur = (key: 'price' | 'channelPrice') => (form[key] = roundPrice(form[key], form.priceType))
</script>

<template>
  <div v-if="paid" :class="{ columns: channel }">
    <div>
      <NFormItem
        v-if="readOnly"
        :label="t(channel ? 'editor.price.officialRank' : 'editor.price.rank')"
        required
        v-bind="fieldProps('priceRank')"
      >
        <NSelect
          :value="form.priceRank >= 0 ? form.priceRank : null"
          :options="ranks"
          :placeholder="t('editor.price.rankPlaceholder')"
          @update:value="pickRank"
        />
      </NFormItem>
      <NFormItem :label="t(channel ? 'editor.price.officialPrice' : 'editor.price.price')" required>
        <NInputNumber
          :value="form.price"
          :min="10"
          :step="10"
          :disabled="readOnly"
          @update:value="(v: number | null) => (form.price = v ?? 0)"
          @blur="blur('price')"
        />
      </NFormItem>
    </div>
    <div v-if="channel">
      <NFormItem v-if="readOnly" :label="t('editor.price.channelRank')">
        <NSelect
          :value="form.channelPriceRank >= 0 ? form.channelPriceRank : null"
          :options="ranks"
          :placeholder="t('editor.price.rankPlaceholder')"
          @update:value="pickChannelRank"
        />
      </NFormItem>
      <NFormItem :label="t('editor.price.channelPrice')" v-bind="fieldProps('channelPrice')">
        <div class="stack">
          <NInputNumber
            :value="form.channelPrice"
            :min="10"
            :step="10"
            :disabled="readOnly"
            @update:value="(v: number | null) => (form.channelPrice = v ?? 0)"
            @blur="blur('channelPrice')"
          />
          <FieldNote v-if="lower" :text="t('editor.price.channelLower')" tone="warning" />
        </div>
      </NFormItem>
    </div>
  </div>
</template>

<style scoped>
.columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--nw-sp-4);
}

.stack {
  display: grid;
  gap: var(--nw-sp-1);
}
</style>
