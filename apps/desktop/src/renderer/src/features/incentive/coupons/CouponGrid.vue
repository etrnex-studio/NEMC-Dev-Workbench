<script setup lang="ts">
/** 我的推广券：每页 12 张，按有效期从早到晚；30 天内过期的标红。 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NPagination } from 'naive-ui'
import { Ticket } from 'lucide-vue-next'
import type { PromotionCoupon } from '../../../../../shared/dto/incentive'
import EmptyState from '../../../components/base/EmptyState.vue'
import { useLoader } from '../../../composables/use-request'
import { formatDate } from '../../../lib/date-format'
import { incentiveApi } from '../incentive-api'
import { couponExpiry } from './coupon-rules'

const emit = defineEmits<{ use: [] }>()
const { t } = useI18n()
const page = ref(1)
const list = useLoader(() => incentiveApi.coupons((page.value - 1) * 12))
const items = computed(() => list.data.value?.items ?? [])

function expiryText(c: PromotionCoupon): { text: string; expiring: boolean } {
  const state = couponExpiry(c.expireAt, Date.now())
  const date = formatDate(c.expireAt)
  if (state === 'normal')
    return { text: t('incentive.coupons.expireAt', { date }), expiring: false }
  if (state === 'expiring')
    return { text: t('incentive.coupons.expiring', { date }), expiring: true }
  return { text: date, expiring: false }
}

const typeName = (type: string): string =>
  type === 'month' ? t('incentive.coupons.types.month') : type

defineExpose({ reload: () => list.load() })
void list.load()
</script>

<template>
  <div class="coupons">
    <div v-if="items.length" class="coupons__grid">
      <div v-for="(c, i) in items" :key="c.id" class="coupon nw-rise" :style="{ '--i': i }">
        <div class="coupon__body">
          <Ticket :size="20" class="coupon__icon" />
          <b>{{ c.name }}</b>
          <span class="coupon__type">{{ typeName(c.type) }}</span>
          <p class="coupon__desc">{{ c.description }}</p>
        </div>
        <div class="coupon__foot">
          <span :class="{ 'is-expiring': expiryText(c).expiring }">{{ expiryText(c).text }}</span>
          <NButton size="small" type="primary" @click="emit('use')">{{
            t('incentive.coupons.use')
          }}</NButton>
        </div>
      </div>
    </div>
    <NCard v-else-if="list.data.value">
      <EmptyState :title="t('incentive.coupons.none')" />
    </NCard>
    <NPagination
      v-if="(list.data.value?.total ?? 0) > 0"
      v-model:page="page"
      :page-size="12"
      :item-count="list.data.value?.total ?? 0"
      show-quick-jumper
      :prefix="
        ({ itemCount }: { itemCount?: number }) => t('incentive.total', { n: itemCount ?? 0 })
      "
      class="coupons__pages"
      @update:page="list.load()"
    />
  </div>
</template>

<style scoped>
.coupons {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--nw-sp-3);
}

.coupons__grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--nw-sp-3);
}

.coupon {
  display: grid;
  grid-template-rows: 1fr auto;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-lg);
  background: var(--nw-bg-raised);
  overflow: hidden;
  transition: border-color var(--nw-dur) var(--nw-ease);
}

.coupon:hover {
  border-color: var(--nw-border-strong);
}

.coupon__body {
  display: grid;
  gap: var(--nw-sp-1);
  padding: var(--nw-sp-4);
  border-left: 3px solid var(--nw-primary);
}

.coupon__icon {
  color: var(--nw-primary);
}

.coupon__type {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.coupon__desc {
  margin: var(--nw-sp-1) 0 0;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.coupon__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-2);
  padding: var(--nw-sp-2) var(--nw-sp-4);
  border-top: 1px dashed var(--nw-border-strong);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.is-expiring {
  color: var(--nw-error);
}

.coupons__pages {
  justify-content: flex-end;
}
</style>
