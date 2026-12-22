<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NAlert, NBadge, NButton, NCard, NTab, NTabs } from 'naive-ui'
import EmptyState from '../../../components/base/EmptyState.vue'
import PageHeader from '../../../components/base/PageHeader.vue'
import PageLayout from '../../../layouts/PageLayout.vue'
import { useBadgesStore } from '../../../stores/badges.store'
import { useSessionStore } from '../../../stores/session.store'
import DiscountPanel from '../activities/DiscountPanel.vue'
import ModuleActivityPanel from '../activities/ModuleActivityPanel.vue'
import BatchGiftPanel from '../batch-gift/BatchGiftPanel.vue'
import CouponActivityPanel from '../coupon-activity/CouponActivityPanel.vue'
import { useLoader } from '../../../composables/use-request'
import FlashSalePanel from '../flash-sale/FlashSalePanel.vue'
import { marketingApi } from '../marketing-api'
import PromotionPanel from '../promotion/PromotionPanel.vue'

const TABS = [
  'discount',
  'moduleActivity',
  'pcPromotion',
  'pePromotion',
  'flashSale',
  'batchGift',
  'couponActivity'
] as const
type Tab = (typeof TABS)[number]

const { t } = useI18n()
/** 标签名：消费券活动沿用激励中心的文本，其余在 marketing.tabs 下。 */
const tabLabel = (key: Tab): string =>
  key === 'couponActivity' ? t('incentive.couponActivity.tab') : t(`marketing.tabs.${key}`)
const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const badges = useBadgesStore()
const context = useLoader(() => marketingApi.context())

/** 当前标签记录在查询参数中，便于从其他页面直接跳转。 */
const tab = computed<Tab>({
  get: () => TABS.find((x) => x === route.query['tab']) ?? 'discount',
  set: (value) => void router.replace({ query: { tab: value } })
})
const accountKey = computed(() => session.view?.activeId ?? null)

watch(
  accountKey,
  (key) => {
    context.reset()
    if (key) void context.load()
  },
  { immediate: true }
)
</script>

<template>
  <PageLayout>
    <div class="features">
      <PageHeader
        :title="t('nav.platformFeatures')"
        :crumbs="[t('nav.groups.works'), t('nav.platformFeatures')]"
      >
        <template #meta>
          <span>{{ t('marketing.meta') }}</span>
        </template>
      </PageHeader>
      <template v-if="accountKey && context.data.value?.signedIn">
        <NAlert v-if="context.data.value.demo" type="info" :show-icon="true">{{
          t('marketing.demoNotice')
        }}</NAlert>
        <NTabs :key="accountKey" v-model:value="tab" type="line">
          <NTab v-for="key in TABS" :key="key" :name="key">
            <NBadge
              :show="key === 'moduleActivity' && badges.badges.reviewActivity"
              dot
              :offset="[6, -2]"
            >
              {{ tabLabel(key) }}
            </NBadge>
          </NTab>
        </NTabs>
        <!-- 内容按需加载，切换时淡入；不用 NTabs 的 animated（它在内容加载前量高并裁剪） -->
        <Transition name="nw-page" mode="out-in">
          <DiscountPanel v-if="tab === 'discount'" :key="`discount-${accountKey}`" />
          <ModuleActivityPanel
            v-else-if="tab === 'moduleActivity'"
            :key="`moduleActivity-${accountKey}`"
          />
          <PromotionPanel
            v-else-if="tab === 'pcPromotion' || tab === 'pePromotion'"
            :key="`${tab}-${accountKey}`"
            :platform="tab === 'pcPromotion' ? 'pc' : 'pe'"
            :demo="context.data.value.demo"
          />
          <FlashSalePanel v-else-if="tab === 'flashSale'" :key="`flashSale-${accountKey}`" />
          <BatchGiftPanel
            v-else-if="tab === 'batchGift'"
            :key="`batchGift-${accountKey}`"
            :demo="context.data.value.demo"
          />
          <CouponActivityPanel v-else :key="`couponActivity-${accountKey}`" />
        </Transition>
      </template>
      <NCard v-else-if="session.ready && !accountKey">
        <EmptyState
          :title="t('marketing.signedOut.title')"
          :description="t('marketing.signedOut.desc')"
        >
          <template #action>
            <NButton type="primary" @click="router.push({ name: 'login' })">{{
              t('marketing.signedOut.action')
            }}</NButton>
          </template>
        </EmptyState>
      </NCard>
    </div>
  </PageLayout>
</template>

<style scoped>
.features {
  display: grid;
  gap: var(--nw-sp-4);
}
</style>
