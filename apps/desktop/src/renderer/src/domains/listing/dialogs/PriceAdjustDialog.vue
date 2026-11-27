<script setup lang="ts">
/** 定价调整：档位版（可带渠道价两栏）或旧版（按原价幅度），提交前二次确认（components.md §4.3.12）。 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NFormItem, NInputNumber, NRadio, NSpin, useMessage } from 'naive-ui'
import type { ListingRowView, PriceChange } from '../../../../../shared/dto/listing'
import AppDialog from '../../../components/base/AppDialog.vue'
import { useLoader, useRequest } from '../../../composables/use-request'
import { listingApi } from '../listing-api'
import { legacyRange, roundTen, validateRankForm, type PriceSide } from '../price-rules'
import { useConfirm } from '../../../composables/use-confirm'
import PriceSideFields from './PriceSideFields.vue'

const props = defineProps<{ row: ListingRowView | null }>()
const emit = defineEmits<{ close: []; done: [] }>()
const { t, tm } = useI18n()
const message = useMessage()
const confirm = useConfirm()
const { run } = useRequest()
const info = useLoader(() => listingApi.priceInfo(props.row?.id ?? ''))
const official = reactive<PriceSide>({ price: null, rank: null })
const channel = reactive<PriceSide>({ price: null, rank: null })
const busy = ref(false)

const view = computed(() => info.data.value)
const type = computed(() => (view.value?.price.priceType === 'point' ? 'point' : 'diamond'))
const range = computed(() => legacyRange(type.value, view.value?.price.price ?? 0))
const hints = computed(() => {
  const key = `listing.dialogs.price.${type.value === 'point' ? 'legacyPoint' : 'legacyDiamond'}`
  return (tm(key) as unknown[]).map((_, i) => t(`${key}.${i}`))
})
const amount = (n: number | null) => t(`listing.dialogs.price.amount.${type.value}`, { n: n ?? 0 })
const side = (prefix: 'official' | 'channel' | '') => ({
  original: t(`listing.dialogs.price.${prefix ? `${prefix}Original` : 'original'}`),
  current: t(`listing.dialogs.price.${prefix ? `${prefix}Current` : 'current'}`),
  rank: t(`listing.dialogs.price.${prefix ? `${prefix}Rank` : 'rank'}`)
})

watch(
  () => props.row,
  async (row) => {
    info.data.value = null
    if (!row || !(await info.load()) || !view.value) return
    const p = view.value.price
    Object.assign(official, { price: p.price, rank: p.priceRank >= 0 ? p.priceRank : null })
    Object.assign(channel, {
      price: p.channelPrice || null,
      rank: p.channelPriceRank >= 0 ? p.channelPriceRank : null
    })
  }
)

/** 旧版只提交类型与价格，价格须在允许的幅度内。 */
function legacyChange(priceType: PriceChange['priceType']): PriceChange | string {
  const price = official.price
  if (price === null || price < range.value.min || price > range.value.max)
    return 'listing.dialogs.price.officialPrice'
  return { priceType, price }
}

function buildChange(): PriceChange | string {
  const v = view.value
  if (!v) return 'listing.dialogs.price.officialPrice'
  if (!v.rankMode) return legacyChange(v.price.priceType)
  const error = validateRankForm(type.value === 'diamond', official, v.channel ? channel : null)
  if (error) return error
  return {
    priceType: v.price.priceType,
    price: official.price ?? 0,
    priceRank: official.rank ?? v.price.priceRank,
    ...(v.channel
      ? { channelPrice: channel.price ?? 0, channelPriceRank: channel.rank ?? -100 }
      : {})
  }
}

async function submit(): Promise<void> {
  const change = buildChange()
  if (typeof change === 'string') return void message.warning(t(change))
  const content =
    change.channelPrice === undefined
      ? t('listing.dialogs.price.confirm', { price: amount(change.price) })
      : t('listing.dialogs.price.confirmChannel', {
          price: amount(change.price),
          channel: amount(change.channelPrice)
        })
  if (!(await confirm({ content })) || !props.row) return
  busy.value = true
  const done = await run(
    () => listingApi.changePrice(props.row?.id ?? '', change),
    t('listing.dialogs.price.done')
  )
  busy.value = false
  if (done !== undefined) emit('done')
}
</script>

<template>
  <AppDialog
    :show="row !== null"
    :title="t('listing.dialogs.price.title')"
    :size="view?.rankMode ? 'xl' : 'sm'"
    :mask-closable="false"
    @close="emit('close')"
  >
    <NSpin :show="info.loading.value">
      <div class="price">
        <NFormItem
          :label="t('listing.dialogs.price.name')"
          label-placement="left"
          :show-feedback="false"
        >
          {{ row?.name }}
        </NFormItem>
        <NFormItem
          :label="t('listing.dialogs.price.id')"
          label-placement="left"
          :show-feedback="false"
        >
          {{ row?.id }}
        </NFormItem>
        <template v-if="view?.rankMode">
          <div class="price__sides" :class="{ 'is-dual': view.channel }">
            <PriceSideFields
              v-model:price="official.price"
              v-model:rank="official.rank"
              :labels="side(view.channel ? 'official' : '')"
              :type="type"
              :original="view.price.price"
              :ranks="view.ranks"
              :current-rank="view.price.priceRank"
            />
            <PriceSideFields
              v-if="view.channel"
              v-model:price="channel.price"
              v-model:rank="channel.rank"
              :labels="side('channel')"
              :type="type"
              :original="view.price.channelPrice"
              :ranks="view.ranks"
              :current-rank="view.price.channelPriceRank"
            />
          </div>
          <p v-if="view.tip" class="price__tip">{{ view.tip }}</p>
        </template>
        <template v-else-if="view">
          <NFormItem
            :label="t('listing.dialogs.price.original')"
            label-placement="left"
            :show-feedback="false"
          >
            {{ amount(view.price.price) }}
          </NFormItem>
          <NFormItem
            :label="t('listing.dialogs.price.newPrice')"
            label-placement="left"
            :show-feedback="false"
          >
            <div class="price__legacy">
              <NRadio checked>{{ t(`listing.dialogs.price.${type}`) }}</NRadio>
              <NInputNumber
                v-model:value="official.price"
                :min="range.min"
                :max="range.max"
                :step="10"
                @update:value="
                  (v: number | null) => (official.price = v === null ? null : roundTen(v))
                "
              />
            </div>
          </NFormItem>
          <p v-for="hint in hints" :key="hint" class="price__tip">{{ hint }}</p>
        </template>
      </div>
    </NSpin>
    <template #action>
      <div class="actions">
        <NButton @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" :loading="busy" :disabled="!view" @click="submit">{{
          t('listing.dialogs.price.submit')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.price {
  display: grid;
  gap: var(--nw-sp-2);
}

.price__sides {
  display: grid;
  gap: var(--nw-sp-5);
}

.price__sides.is-dual {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.price__legacy {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-3);
}

.price__tip {
  margin: 0;
  white-space: pre-wrap;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
