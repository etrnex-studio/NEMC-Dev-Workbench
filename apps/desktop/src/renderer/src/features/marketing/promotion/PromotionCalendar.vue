<script setup lang="ts">
/** 推广位日历：每周显示查看详情、申请或竞拍、不能参与的原因；规则见 calendar-rules.ts。 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'
import type {
  PromotionMode,
  PromotionPlatform,
  PromotionSlot
} from '../../../../../shared/dto/marketing'
import { addDays, type Week } from '../../../components/domain/week-calendar'
import WeekCalendar from '../../../components/domain/WeekCalendar.vue'
import { useLoader } from '../../../composables/use-request'
import { hotItemWeekAction, isFansDay, weekAction, type WeekAction } from './calendar-rules'
import { promotionApi } from './promotion-api'

const props = defineProps<{
  position: PromotionSlot
  platform: PromotionPlatform
  mode: PromotionMode
}>()
const emit = defineEmits<{
  act: [weekStart: number, recentlyApplied: boolean]
  detail: [weekStart: number]
  loaded: [canPayDeposit: boolean]
}>()
const { t } = useI18n()
const today = new Date()
// 网页端默认显示“今天 + 14 天”所在的月份，也就是最早可申请的月份
const home = new Date(addDays(today, 14).getFullYear(), addDays(today, 14).getMonth(), 1)
const month = ref(home)

const hotItem = computed(() => props.position.key === 'hotItem')
const target = computed(() => (hotItem.value ? 'hot_item' : props.platform))
const data = useLoader(() => promotionApi.eligibility(target.value, props.mode))
const list = computed(() => data.data.value?.weeks ?? [])
const actionText = computed(() =>
  t(
    props.mode === 'apply' ? 'marketing.promotion.actions.apply' : 'marketing.promotion.actions.bid'
  )
)
const homeLabel = computed(() =>
  t(props.mode === 'apply' ? 'marketing.promotion.homeApply' : 'marketing.promotion.homeAuction')
)
const dim = computed(() => (props.position.weekendOnly ? (d: Date) => !isFansDay(d) : undefined))

const actionsOf = (week: Week) =>
  hotItem.value ? hotItemWeekAction(week, list.value, today) : weekAction(week, list.value, today)
const fallback = computed(() =>
  t(hotItem.value ? 'marketing.promotion.creditLow' : 'marketing.promotion.closed')
)
/** 网页端改写成短提示的几类原因显示对应文案，其余原样显示平台原因。 */
const blockedText = (a: WeekAction): string =>
  a.reasonKind === 'other'
    ? a.reason || fallback.value
    : t(`marketing.promotion.blockReasons.${a.reasonKind}`)

async function load(): Promise<void> {
  if (await data.load()) emit('loaded', data.data.value?.canPayDeposit ?? true)
}

onMounted(() => void load())
watch(
  () => [props.position.key, props.mode],
  () => void load()
)
defineExpose({ reload: load })
</script>

<template>
  <WeekCalendar
    v-model:month="month"
    :today="today"
    :home-month="home"
    :home-label="homeLabel"
    :dim="dim"
  >
    <template #actions="{ week }">
      <template v-for="a in [actionsOf(week)]" :key="a.key">
        <NButton v-if="a.detail" size="tiny" secondary @click="emit('detail', a.key)">{{
          t('marketing.promotion.actions.detail')
        }}</NButton>
        <NButton v-if="a.apply" size="tiny" type="primary" @click="emit('act', a.key, a.recent)">{{
          actionText
        }}</NButton>
        <NButton v-if="a.blocked" size="tiny" disabled>{{ blockedText(a) }}</NButton>
      </template>
    </template>
  </WeekCalendar>
</template>
