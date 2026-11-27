<script setup lang="ts">
/** 周末秒杀：与网页端一样按月历展示，每周一行“申请”，可申请的是今天之后第 9 至 22 天内未满额的周五至周日。 */
import { computed, h, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NDataTable, NTab, NTabs, NTag, type DataTableColumns } from 'naive-ui'
import type { FlashSaleApplication } from '../../../../../shared/dto/marketing'
import { type Week } from '../../../components/domain/week-calendar'
import WeekCalendar from '../../../components/domain/WeekCalendar.vue'
import { useLoader } from '../../../composables/use-request'
import { formatDate } from '../../../lib/date-format'
import FlashSaleApplyDialog from './FlashSaleApplyDialog.vue'
import { flashSaleApi } from './flash-sale-api'
import AppDialog from '../../../components/base/AppDialog.vue'
import { tableScrollX } from '../../../components/base/table-width'

// 网页端“规则说明”指向的开发者课程页面
const RULES_URL =
  'https://mc.163.com/dev/mcmanual/mc-dev/mcguide/40-%E6%B4%BB%E5%8A%A8%E3%80%81%E6%8E%A8%E5%B9%BF%E4%B8%8E%E6%94%B6%E7%9B%8A/%E8%AF%BE%E7%A8%8B05-%E5%91%A8%E6%9C%AB%E7%A7%92%E6%9D%80.html?catalog=1'

const { t } = useI18n()
const calendar = useLoader(() => flashSaleApi.calendar())
const history = useLoader(() => flashSaleApi.history())
const applyDays = ref<string[] | null>(null)
const showHistory = ref(false)
const today = new Date()
const month = ref(new Date(today.getFullYear(), today.getMonth(), 1))

const ymd = (d: Date) => formatDate(d, '')
const open = computed(
  () => new Set((calendar.data.value?.days ?? []).filter((d) => !d.full).map((d) => d.date))
)
const applicable = (d: Date) => open.value.has(ymd(d))
const daysOf = (week: Week) => week.filter(applicable).map(ymd)
// “返回可申请月”回到第一个可申请日期所在的月份
const home = computed(() => {
  const first = calendar.data.value?.days.find((d) => !d.full)?.date
  return first ? new Date(Number(first.slice(0, 4)), Number(first.slice(4, 6)) - 1, 1) : month.value
})

const STATUS_TYPE: Record<FlashSaleApplication['status'], 'success' | 'info' | 'default'> = {
  reviewing: 'info',
  approved: 'success',
  onShelf: 'success',
  rejected: 'default',
  cancelled: 'default',
  offShelf: 'default',
  unknown: 'default'
}
const columns = computed<DataTableColumns<FlashSaleApplication>>(() => [
  {
    title: t('marketing.flashSale.appliedAt'),
    key: 'date',
    sorter: (a, b) => a.date.localeCompare(b.date)
  },
  { title: t('marketing.flashSale.itemId'), key: 'itemId' },
  { title: t('marketing.flashSale.itemName'), key: 'itemName' },
  {
    title: t('marketing.flashSale.result'),
    key: 'status',
    render: (r) =>
      h(NTag, { size: 'small', bordered: false, type: STATUS_TYPE[r.status] }, () =>
        t(`marketing.flashSale.status.${r.status}`)
      )
  }
])

function openHistory(): void {
  showHistory.value = true
  void history.load()
}

function done(): void {
  applyDays.value = null
  void calendar.load()
}

onMounted(async () => {
  if (await calendar.load()) month.value = home.value
})
</script>

<template>
  <div class="flash">
    <div class="flash__links">
      <NButton size="small" @click="openHistory">{{ t('marketing.flashSale.history') }}</NButton>
      <NButton size="small" @click="flashSaleApi.openExternal(RULES_URL)">{{
        t('marketing.common.rules')
      }}</NButton>
    </div>
    <NTabs value="apply" type="segment" size="small" class="flash__modes">
      <NTab name="apply" :tab="t('marketing.flashSale.apply')" />
    </NTabs>
    <h2 class="flash__title">{{ t('marketing.flashSale.title') }}</h2>
    <WeekCalendar
      v-if="calendar.data.value"
      v-model:month="month"
      :today="today"
      :home-month="home"
      :home-label="t('marketing.flashSale.homeLabel')"
      :dim="(d: Date) => !applicable(d)"
    >
      <template #actions="{ week }">
        <NButton
          size="tiny"
          type="primary"
          :disabled="!daysOf(week).length"
          @click="applyDays = daysOf(week)"
          >{{ t('marketing.flashSale.apply') }}</NButton
        >
      </template>
    </WeekCalendar>
    <FlashSaleApplyDialog
      v-if="calendar.data.value"
      :rules="calendar.data.value.rules"
      :days="applyDays"
      @close="applyDays = null"
      @done="done"
    />
    <AppDialog
      :show="showHistory"
      :title="t('marketing.flashSale.history')"
      size="xl"
      @close="showHistory = false"
    >
      <NDataTable
        :columns="columns"
        :scroll-x="tableScrollX(columns)"
        :data="[...(history.data.value ?? [])]"
        :loading="history.loading.value"
        size="small"
      />
    </AppDialog>
  </div>
</template>

<style scoped>
.flash {
  display: grid;
  gap: var(--nw-sp-3);
}

.flash__links {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}

.flash__modes {
  width: max-content;
  min-width: 120px;
}

.flash__title {
  margin: 0;
  font-size: var(--nw-fs-lg);
  text-align: center;
}
</style>
