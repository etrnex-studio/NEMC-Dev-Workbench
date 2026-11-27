<script setup lang="ts">
/** 折扣：已添加的折扣以可关闭标签显示；“添加折扣”展开填写折扣与活动时段，时段不能重叠。 */
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NDatePicker, NInputNumber, NTag, useMessage } from 'naive-ui'
import { Plus } from 'lucide-vue-next'
import { formatDate } from '../../../../../lib/date-format'
import { useEditorState } from '../../composables/use-editor-state'
import { discountBounds } from '../../model/options'
import { discounted, hasChannelPrice } from '../../model/price'
import FieldNote from '../shell/FieldNote.vue'

const { t } = useI18n()
const message = useMessage()
const { env, form } = useEditorState()
const official = env.ctx.user.official
const DAY_END_MS = 86_399_000

const open = ref(false)
const draft = reactive({
  discount: 90 as number | null,
  vip: null as number | null,
  channel: null as number | null,
  channelVip: null as number | null,
  range: null as [number, number] | null
})
const bounds = computed(() => discountBounds(form, env))
const channel = computed(() => hasChannelPrice(form, env))
const unit = computed(() =>
  t(form.priceType === 'point' ? 'editor.price.unitPoint' : 'editor.price.unitDiamond')
)

const day = (ms: number) => formatDate(ms, '.')
const tags = computed(() =>
  form.discounts.map((d) =>
    t('editor.price.discountTag', {
      from: day(d.beginAt),
      to: day(d.endAt),
      discount: d.discount,
      price: discounted(form.price, d.discount),
      unit: unit.value
    })
  )
)

function start(): void {
  Object.assign(draft, {
    discount: Math.max(90, bounds.value.min),
    vip: null,
    channel: null,
    channelVip: null,
    range: null
  })
  open.value = true
}

/** 返回错误文案键；通过时为 null。 */
function check(beginAt: number, endAt: number): string | null {
  if (form.discounts.some((d) => beginAt <= d.endAt && endAt >= d.beginAt))
    return 'editor.price.discountOverlap'
  const channelPrice = discounted(form.channelPrice, draft.channel ?? draft.discount ?? 100)
  if (channel.value && channelPrice < discounted(form.price, draft.discount ?? 100))
    return 'editor.price.discountChannelLower'
  return null
}

function confirm(): void {
  if (!draft.range) return void message.error(t('editor.price.discountRange'))
  if (draft.discount === null) return void message.error(t('editor.price.discountValue'))
  const [beginAt, last] = draft.range
  const endAt = last + DAY_END_MS
  const error = check(beginAt, endAt)
  if (error) return void message.error(t(error))
  form.discounts = [
    ...form.discounts,
    {
      discount: draft.discount,
      vipDiscount: official ? draft.vip : null,
      channelDiscount: channel.value ? draft.channel : null,
      channelVipDiscount: channel.value && official ? draft.channelVip : null,
      beginAt,
      endAt
    }
  ]
  open.value = false
}

const remove = (index: number) => (form.discounts = form.discounts.filter((_, i) => i !== index))
</script>

<template>
  <div class="discount">
    <div v-if="tags.length" class="discount__tags">
      <NTag
        v-for="(tag, i) in tags"
        :key="tag"
        :bordered="false"
        closable
        class="nw-rise"
        :style="{ '--i': i }"
        @close="remove(i)"
      >
        {{ tag }}
      </NTag>
    </div>
    <NButton v-if="!open" size="small" :disabled="!bounds.allowed" @click="start">
      <template #icon><Plus :size="14" /></template>
      {{ t('editor.price.addDiscount') }}
    </NButton>
    <FieldNote v-if="!bounds.allowed" :text="t('editor.price.discountNotAllowed')" tone="warning" />
    <Transition name="nw-fade">
      <div v-if="open" class="discount__panel">
        <label>{{ t('editor.price.discountPercent') }}</label>
        <NInputNumber v-model:value="draft.discount" :min="bounds.min" :max="100" size="small" />
        <template v-if="official">
          <label>{{ t('editor.price.vipDiscount') }}</label>
          <NInputNumber
            v-model:value="draft.vip"
            :min="1"
            :max="draft.discount ?? 100"
            size="small"
            clearable
          />
        </template>
        <template v-if="channel">
          <label>{{ t('editor.price.channelDiscount') }}</label>
          <NInputNumber
            v-model:value="draft.channel"
            :min="bounds.min"
            :max="100"
            size="small"
            clearable
          />
        </template>
        <template v-if="channel && official">
          <label>{{ t('editor.price.channelVipDiscount') }}</label>
          <NInputNumber
            v-model:value="draft.channelVip"
            :min="1"
            :max="draft.channel ?? 100"
            size="small"
            clearable
          />
        </template>
        <label>{{ t('editor.price.discountPeriod') }}</label>
        <div>
          <NDatePicker v-model:value="draft.range" type="daterange" size="small" clearable />
        </div>
        <div class="discount__actions">
          <NButton size="small" @click="open = false">{{ t('common.cancel') }}</NButton>
          <NButton size="small" type="primary" @click="confirm">{{
            t('editor.common.confirm')
          }}</NButton>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.discount {
  display: grid;
  gap: var(--nw-sp-2);
  width: 100%;
}

.discount__tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
}

.discount__panel {
  display: grid;
  grid-template-columns: 140px minmax(0, 1fr);
  align-items: center;
  gap: var(--nw-sp-2) var(--nw-sp-3);
  max-width: 560px;
  padding: var(--nw-sp-3);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-panel);
}

.discount__panel label {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.discount__actions {
  grid-column: 1 / -1;
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
