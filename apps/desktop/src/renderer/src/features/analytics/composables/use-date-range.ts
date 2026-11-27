import { computed, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'
import type { AnalyticsDateRange } from '../../../../../shared/dto/analytics'
import { formatDate } from '../../../lib/date-format'
import { lastDays, monthRange, spanDays, monthsBetween, toRange, type PickerRange } from './dates'

export interface Shortcut {
  /** i18n 键与参数。 */
  readonly label: readonly [key: string, params?: Record<string, number>]
  readonly value: () => PickerRange
}

export interface DateRangeOptions {
  readonly shortcuts: readonly Shortcut[]
  readonly initial: () => PickerRange
  readonly maxDays?: number
  readonly maxMonths?: number
  /** 起始日期下限（YYYY-MM-DD），见 docs/internal/platform/features/data-income.md §3.2。 */
  readonly minDate?: () => string
  /** 月份选择：范围展开到整月。 */
  readonly months?: boolean
}

/** 日期范围：快捷选项、跨度上限与起始日期下限，与网页端的提示一致。 */
export function useDateRange(options: DateRangeOptions) {
  const { t } = useI18n()
  const message = useMessage()
  const value = ref<PickerRange | null>(options.initial()) as Ref<PickerRange | null>

  const range = computed<AnalyticsDateRange | null>(() => {
    if (!value.value) return null
    return options.months ? monthRange(value.value) : toRange(value.value)
  })

  const shortcuts = computed(() =>
    Object.fromEntries(options.shortcuts.map((s) => [t(s.label[0], s.label[1] ?? {}), s.value]))
  )

  function tooLong(next: PickerRange): string | null {
    if (options.maxDays && spanDays(next) > options.maxDays) {
      return t('analytics.range.tooLong', { n: options.maxDays })
    }
    if (options.maxMonths && monthsBetween(next) > options.maxMonths) {
      return t('analytics.range.tooLongMonths', { n: options.maxMonths })
    }
    return null
  }

  function limitText(min: string): string {
    const [y, m, d] = min.split('-').map(Number)
    return t('analytics.range.limit', { date: t('analytics.range.longDate', { y, m, d }) })
  }

  /** 起始日期早于下限：结束日期也更早则清空，否则把起始日期改成下限。 */
  function clampToMin(next: PickerRange): PickerRange | null {
    const min = options.minDate?.()
    if (!min || formatDate(next[0]) >= min) return next
    if (formatDate(next[1]) < min) {
      message.error(limitText(min))
      return null
    }
    message.warning(limitText(min))
    return [new Date(`${min}T00:00:00`).getTime(), next[1]]
  }

  function update(next: PickerRange | null): void {
    if (!next) {
      value.value = null
      return
    }
    const error = tooLong(next)
    if (error) {
      message.warning(error)
      value.value = null
      return
    }
    value.value = clampToMin(next)
  }

  /** 指标变化可能改变下限（日活），重新校验当前范围。 */
  const recheck = (): void => update(value.value)

  return { value, range, shortcuts, update, recheck }
}

/** 截至昨天的“近 n 天”快捷项。 */
export const lastDaysShortcut = (n: number): Shortcut => ({
  label: ['analytics.range.lastDays', { n }],
  value: () => lastDays(n)
})
