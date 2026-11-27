<script setup lang="ts">
/** “日期”标签加范围选择器；快捷项、可选范围与分隔符由调用方给出。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NDatePicker } from 'naive-ui'
import type { PickerRange } from '../composables/dates'

const props = withDefaults(
  defineProps<{
    value: PickerRange | null
    shortcuts: Record<string, () => PickerRange>
    months?: boolean
    /** 只允许选择的范围（含两端，本地 0 点时间戳）。 */
    window?: PickerRange
    separator?: boolean
  }>(),
  { months: false, window: undefined, separator: false }
)
const emit = defineEmits<{ update: [value: PickerRange | null] }>()
const { t } = useI18n()

const placeholders = computed(() =>
  props.months
    ? [t('analytics.common.startMonth'), t('analytics.common.endMonth')]
    : [t('analytics.common.startDate'), t('analytics.common.endDate')]
)

function disabled(time: number): boolean {
  if (!props.window) return false
  return time < props.window[0] || time > props.window[1]
}
</script>

<template>
  <div class="range">
    <span class="range__label">{{ t('analytics.common.date') }}</span>
    <NDatePicker
      :value="value"
      :type="months ? 'monthrange' : 'daterange'"
      :shortcuts="shortcuts"
      :start-placeholder="placeholders[0]"
      :end-placeholder="placeholders[1]"
      :separator="separator ? t('analytics.common.to') : undefined"
      :is-date-disabled="window ? disabled : undefined"
      clearable
      class="range__picker"
      @update:value="(v: PickerRange | null) => emit('update', v)"
    />
  </div>
</template>

<style scoped>
.range {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
}

.range__label {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.range__picker {
  width: 300px;
}
</style>
