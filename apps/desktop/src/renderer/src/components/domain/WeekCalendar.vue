<script setup lang="ts">
/** 按周操作的月历：周一开头 6 × 7，每行右侧是该周的操作。文本由调用方翻译后传入。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-vue-next'
import { monthGrid, sameDay, type Week } from './week-calendar'

const props = defineProps<{
  /** 当前显示的月份（任一天）。 */
  month: Date
  today: Date
  /** “返回可申请月”等按钮的文字与目标月份；不传则不显示。 */
  homeLabel?: string
  homeMonth?: Date
  /** 本月中需要置灰的日期，例如发烧平台的周一至周四。 */
  dim?: (day: Date) => boolean
}>()
const emit = defineEmits<{ 'update:month': [month: Date] }>()
defineSlots<{ actions(props: { week: Week; index: number }): unknown }>()
const { t, tm, rt } = useI18n()

const weeks = computed(() => monthGrid(props.month.getFullYear(), props.month.getMonth()))
const weekdays = computed(() => {
  const raw = tm('calendar.weekdays')
  return Array.isArray(raw) ? raw.map((x) => rt(x)) : []
})
const monthKey = computed(() => `${props.month.getFullYear()}-${props.month.getMonth()}`)

const shift = (years: number, months: number): void =>
  emit(
    'update:month',
    new Date(props.month.getFullYear() + years, props.month.getMonth() + months, 1)
  )

const outside = (d: Date): boolean =>
  d.getMonth() !== props.month.getMonth() || Boolean(props.dim?.(d))
</script>

<template>
  <div class="cal">
    <div class="cal__bar">
      <span class="cal__spacer" />
      <div class="cal__nav">
        <NButton
          quaternary
          circle
          size="small"
          :aria-label="t('calendar.prevYear')"
          @click="shift(-1, 0)"
          ><ChevronsLeft :size="16"
        /></NButton>
        <NButton
          quaternary
          circle
          size="small"
          :aria-label="t('calendar.prevMonth')"
          @click="shift(0, -1)"
          ><ChevronLeft :size="16"
        /></NButton>
        <b class="cal__title">{{
          t('calendar.title', { year: month.getFullYear(), month: month.getMonth() + 1 })
        }}</b>
        <NButton
          quaternary
          circle
          size="small"
          :aria-label="t('calendar.nextMonth')"
          @click="shift(0, 1)"
          ><ChevronRight :size="16"
        /></NButton>
        <NButton
          quaternary
          circle
          size="small"
          :aria-label="t('calendar.nextYear')"
          @click="shift(1, 0)"
          ><ChevronsRight :size="16"
        /></NButton>
      </div>
      <span class="cal__spacer cal__spacer--end">
        <NButton
          v-if="homeLabel && homeMonth"
          size="small"
          @click="emit('update:month', homeMonth)"
          >{{ homeLabel }}</NButton
        >
      </span>
    </div>
    <div class="cal__grid">
      <div class="cal__row cal__row--head">
        <span v-for="w in weekdays" :key="w" class="cal__day">{{ w }}</span>
        <span class="cal__actions">{{ t('calendar.actions') }}</span>
      </div>
      <Transition name="nw-fade" mode="out-in">
        <div :key="monthKey">
          <div
            v-for="(week, i) in weeks"
            :key="i"
            class="cal__row nw-rise"
            :class="{ 'is-odd': i % 2 === 1 }"
            :style="{ '--i': i }"
          >
            <span
              v-for="day in week"
              :key="day.getTime()"
              class="cal__day"
              :class="{ 'is-outside': outside(day), 'is-today': sameDay(day, today) }"
              >{{ day.getDate() }}</span
            >
            <span class="cal__actions"><slot name="actions" :week="week" :index="i" /></span>
          </div>
        </div>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
.cal {
  display: grid;
  gap: var(--nw-sp-3);
}

.cal__bar {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
}

.cal__spacer--end {
  justify-self: end;
}

.cal__nav {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-1);
}

.cal__title {
  min-width: 112px;
  text-align: center;
  font-size: var(--nw-fs-md);
}

.cal__grid {
  overflow: hidden;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
}

.cal__row {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr)) 220px;
  align-items: center;
  min-height: 48px;
  background: var(--nw-bg-raised);
  transition: background-color var(--nw-dur) var(--nw-ease);
}

.cal__row.is-odd {
  background: var(--nw-bg-panel);
}

.cal__row:not(.cal__row--head):hover {
  background: var(--nw-bg-strong);
}

.cal__row--head {
  min-height: 36px;
  background: var(--nw-bg-overlay);
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.cal__day {
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.cal__day.is-outside {
  color: var(--nw-text-3);
  opacity: 0.45;
}

.cal__day.is-today {
  justify-self: center;
  width: 28px;
  line-height: 28px;
  border-radius: 50%;
  background: var(--nw-primary);
  color: var(--nw-on-primary);
  opacity: 1;
}

.cal__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
  padding: var(--nw-sp-1) var(--nw-sp-3);
}
</style>
