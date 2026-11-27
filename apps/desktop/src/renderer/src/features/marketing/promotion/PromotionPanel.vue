<script setup lang="ts">
/** 电脑版或手机版推广位：各位置的申请与竞拍日历、保证金、我的申请（申请记录与竞拍记录）。 */
import { computed, onMounted, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NTab, NTabs, useDialog, useMessage } from 'naive-ui'
import { isOk } from '@workbench/shared'
import type {
  PromotionApplicationView,
  PromotionPlatform
} from '../../../../../shared/dto/marketing'
import EmptyState from '../../../components/base/EmptyState.vue'
import { useLoader } from '../../../composables/use-request'
import ApplicationDetailDialog from './ApplicationDetailDialog.vue'
import ApplicationDialog from './ApplicationDialog.vue'
import DepositBar from './DepositBar.vue'
import HotItemDialog, { type HotItemTarget } from './HotItemDialog.vue'
import InfoDialogs from './InfoDialogs.vue'
import InvoiceDialog from './InvoiceDialog.vue'
import MyApplications from './MyApplications.vue'
import PositionDetailDialog, { type PositionDetailTarget } from './PositionDetailDialog.vue'
import PromotionCalendar from './PromotionCalendar.vue'
import { promotionApi } from './promotion-api'
import type { ApplicationTarget } from './use-application-form'
import { MY_APPLY, usePromotionView } from './use-promotion-view'

const props = defineProps<{ platform: PromotionPlatform; demo: boolean }>()
const { t } = useI18n()
const dialog = useDialog()
const message = useMessage()
const overview = useLoader(() => promotionApi.overview())
const o = computed(() => overview.data.value)
const v = usePromotionView(o, toRef(props, 'platform'))

const appTarget = ref<ApplicationTarget | null>(null)
const hotItem = ref<HotItemTarget | null>(null)
const detail = ref<PositionDetailTarget | null>(null)
const detailRow = ref<PromotionApplicationView | null>(null)
const reportRow = ref<PromotionApplicationView | null>(null)
const invoiceId = ref<string | null>(null)
const historyPositionId = ref<string | null>(null)
const agreementView = ref(false)
const agreementDone = ref(false)
const canPayDeposit = ref(true)
const calendarRef = ref<InstanceType<typeof PromotionCalendar> | null>(null)
const mineRef = ref<InstanceType<typeof MyApplications> | null>(null)

const agreement = computed(() => {
  if (o.value?.deposit.agreementRequired && !agreementDone.value) return 'required' as const
  return agreementView.value ? ('view' as const) : null
})
const title = computed(() => {
  const s = v.slot.value
  if (!s) return ''
  const name = t(`marketing.promotion.titles.${s.key}`)
  return t(
    v.mode.value === 'auction'
      ? 'marketing.promotion.titleAuction'
      : 'marketing.promotion.titleApply',
    { name }
  )
})
const modeLabel = (mode: string) =>
  t(
    v.view.value === MY_APPLY
      ? `marketing.promotion.records.${mode}`
      : `marketing.promotion.actions.${mode === 'apply' ? 'apply' : 'bid'}`
  )

function act(weekStart: number, recentlyApplied: boolean): void {
  const slot = v.slot.value
  if (!slot) return
  if (slot.key === 'hotItem') hotItem.value = { weekStart }
  else
    appTarget.value = {
      slot,
      platform: props.platform,
      mode: v.mode.value,
      weekStart,
      recentlyApplied
    }
}

function showDetail(weekStart: number): void {
  const slot = v.slot.value
  const positionId =
    (v.mode.value === 'auction' ? slot?.auctionPositionId : slot?.applyPositionId) ?? ''
  if (slot) detail.value = { slotKey: slot.key, positionId, mode: v.mode.value, weekStart }
}

const slotOf = (key: string) => o.value?.slots.find((s) => s.key === key)

function editRow(row: PromotionApplicationView): void {
  if (row.slot === 'hotItemNewGame' || row.slot === 'hotItemActivity') {
    hotItem.value = { weekStart: row.weekStart ?? 0, editing: row }
    return
  }
  const slot = slotOf(row.slot)
  if (!slot) return
  const target = {
    slot,
    platform: props.platform,
    mode: v.mode.value,
    weekStart: row.weekStart ?? 0,
    recentlyApplied: false
  }
  appTarget.value = { ...target, editing: { kind: 'update', row } }
}

function switchToAuction(row: PromotionApplicationView): void {
  const slot = slotOf(row.slot)
  if (!slot?.auctionPositionId) return
  dialog.warning({
    title: t('marketing.promotion.repeatTitle'),
    content: t('marketing.promotion.toAuctionConfirm'),
    positiveText: t('marketing.common.confirm'),
    negativeText: t('common.cancel'),
    onPositiveClick: () => {
      if ((o.value?.deposit.amount ?? 0) < (v.position(slot.auctionPositionId)?.deposit ?? 0)) {
        message.warning(t('marketing.promotion.needDeposit'))
        return v.open(slot.key, 'auction')
      }
      const target = {
        slot,
        platform: props.platform,
        mode: 'auction' as const,
        weekStart: row.weekStart ?? 0,
        recentlyApplied: false
      }
      appTarget.value = { ...target, editing: { kind: 'switch', row } }
    }
  })
}

function showBill(billId: string): void {
  dialog.info({
    title: t('marketing.promotion.bill.title'),
    content: t(props.demo ? 'marketing.promotion.bill.demo' : 'marketing.promotion.bill.real', {
      billId
    }),
    positiveText: t('marketing.common.confirm')
  })
  void overview.load()
}

function done(): void {
  appTarget.value = null
  hotItem.value = null
  invoiceId.value = null
  void calendarRef.value?.reload()
  void mineRef.value?.reload()
}

// 保证金不足时不显示日历，能否缴纳保证金单独查询
watch(
  () => v.depositShort.value,
  async (short) => {
    if (!short) return
    const result = await promotionApi.eligibility(props.platform, 'auction')
    if (isOk(result)) canPayDeposit.value = result.value.canPayDeposit
  }
)

onMounted(async () => {
  if (await overview.load()) v.init()
})
</script>

<template>
  <div v-if="o" class="promotion">
    <div class="promotion__top">
      <NTabs v-model:value="v.view.value" type="line" size="small" class="promotion__tabs">
        <NTab
          v-for="s in v.slots.value"
          :key="s.key"
          :name="s.key"
          :tab="t(`marketing.promotion.slots.${s.key}`)"
        />
        <NTab :name="MY_APPLY" :tab="t('marketing.promotion.myApply')" />
      </NTabs>
      <div class="promotion__links">
        <NButton size="small" @click="agreementView = true">{{
          t('marketing.promotion.agreementButton')
        }}</NButton>
        <NButton
          v-if="o.tutorialUrl"
          size="small"
          @click="promotionApi.openExternal(o.tutorialUrl)"
          >{{ t('marketing.common.rules') }}</NButton
        >
      </div>
    </div>

    <Transition name="nw-page" mode="out-in">
      <NCard v-if="!v.modes.value.length" :key="`${v.view.value}-none`">
        <EmptyState
          :title="t('marketing.promotion.closedTitle')"
          :description="t('marketing.promotion.closedDesc')"
        />
      </NCard>
      <section v-else :key="`${v.view.value}-${v.mode.value}`" class="promotion__body">
        <NTabs v-model:value="v.mode.value" type="segment" size="small" class="promotion__modes">
          <NTab v-for="m in v.modes.value" :key="m" :name="m" :tab="modeLabel(m)" />
        </NTabs>
        <template v-if="v.slot.value">
          <h2 class="promotion__title">{{ title }}</h2>
          <PromotionCalendar
            v-if="!v.depositShort.value"
            ref="calendarRef"
            :position="v.slot.value"
            :platform="platform"
            :mode="v.mode.value"
            @act="act"
            @detail="showDetail"
            @loaded="(can) => (canPayDeposit = can)"
          />
          <DepositBar
            v-if="v.mode.value === 'auction'"
            :deposit="o.deposit"
            :required="v.requiredDeposit.value"
            :condition="o.auctionCondition"
            :can-pay="canPayDeposit"
            @changed="overview.load()"
            @bill="showBill"
          />
        </template>
        <MyApplications
          v-else
          ref="mineRef"
          :platform="platform"
          :mode="v.mode.value"
          @detail="(row) => (detailRow = row)"
          @report="(row) => (reportRow = row)"
          @edit="editRow"
          @switch-to-auction="switchToAuction"
          @bill="showBill"
        />
      </section>
    </Transition>

    <ApplicationDialog
      :target="appTarget"
      :overview="o"
      @close="appTarget = null"
      @done="done"
      @history="(id) => (historyPositionId = id)"
    />
    <HotItemDialog :target="hotItem" :overview="o" @close="hotItem = null" @done="done" />
    <PositionDetailDialog
      :target="detail"
      :tutorial-url="o.tutorialUrl"
      @close="detail = null"
      @invoice="(id) => (invoiceId = id)"
    />
    <ApplicationDetailDialog
      :row="detailRow"
      :platform="platform"
      :mode="v.mode.value"
      :tutorial-url="o.tutorialUrl"
      @close="detailRow = null"
    />
    <InvoiceDialog :application-id="invoiceId" @close="invoiceId = null" @done="done" />
    <InfoDialogs
      :report-row="reportRow"
      :show-diamond="o.switches.showDiamondContent"
      :history-position-id="historyPositionId"
      :agreement="agreement"
      @close-report="reportRow = null"
      @close-history="historyPositionId = null"
      @agreement-done="agreementDone = true"
      @close-agreement="agreementView = false"
    />
  </div>
</template>

<style scoped>
.promotion {
  display: grid;
  gap: var(--nw-sp-3);
}

.promotion__top {
  display: flex;
  align-items: flex-end;
  gap: var(--nw-sp-3);
}

.promotion__tabs {
  flex: 1;
  min-width: 0;
}

.promotion__links {
  display: flex;
  gap: var(--nw-sp-2);
  padding-bottom: var(--nw-sp-1);
}

.promotion__body {
  display: grid;
  gap: var(--nw-sp-3);
}

.promotion__modes {
  width: max-content;
  min-width: 200px;
}

.promotion__title {
  margin: 0;
  font-size: var(--nw-fs-lg);
  text-align: center;
}
</style>
