<script setup lang="ts">
/** 游戏窗口的样式：开关项，以及颜色、不透明度、大小、位置与锁定的屏幕角；关闭的项锁定显示，不隐藏。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NColorPicker, NInputNumber, NSelect, NSlider, NSwitch } from 'naive-ui'
import type { McdkCorner, McdkWindowStyle } from '../../../../../../shared/dto/mcdk'
import OptionRow from './OptionRow.vue'
import { useOptionField } from './use-option-field'

const props = defineProps<{ value: McdkWindowStyle }>()
const emit = defineEmits<{ change: [patch: Partial<McdkWindowStyle>] }>()
const { t } = useI18n()

const FLAGS = ['alwaysOnTop', 'hideTitleBar', 'hideTaskbarIcon'] as const
const CORNERS: readonly McdkCorner[] = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight']
/** 打开某项时的初始值。 */
const START = {
  titleBarColor: '#1e2024',
  opacity: 230,
  size: { width: 1280, height: 720 },
  position: { x: 0, y: 0 }
} as const

const optionField = useOptionField()
const field = (key: string) => optionField(`window.${key}`)
const cornerOptions = computed(() => [
  { label: t('settings.mcdkOptions.fields.corners.none'), value: 'none' },
  ...CORNERS.map((c) => ({ label: t(`settings.mcdkOptions.fields.corners.${c}`), value: c }))
])
/** 不透明度按百分比显示。 */
const percent = computed(() => Math.round(((props.value.opacity ?? 255) / 255) * 100))

function toggle(key: keyof typeof START, on: boolean): void {
  emit('change', { [key]: on ? START[key] : null })
}
const num = (v: number | null, fallback: number): number => (v === null ? fallback : Math.trunc(v))
</script>

<template>
  <OptionRow v-for="k in FLAGS" :key="k" v-bind="field(k)">
    <NSwitch :value="value[k]" @update:value="(v: boolean) => emit('change', { [k]: v })" />
  </OptionRow>
  <OptionRow v-bind="field('titleBarColor')">
    <div class="color">
      <NColorPicker
        size="small"
        :modes="['hex']"
        :show-alpha="false"
        :disabled="value.titleBarColor === null"
        :value="value.titleBarColor ?? START.titleBarColor"
        @update:value="(v: string) => emit('change', { titleBarColor: v.slice(0, 7) })"
      />
    </div>
    <NSwitch
      :value="value.titleBarColor !== null"
      @update:value="(v: boolean) => toggle('titleBarColor', v)"
    />
  </OptionRow>
  <OptionRow v-bind="field('opacity')">
    <NSlider
      class="slider"
      :min="10"
      :max="100"
      :step="5"
      :disabled="value.opacity === null"
      :value="percent"
      :format-tooltip="(v: number) => `${v}%`"
      @update:value="(v: number) => emit('change', { opacity: Math.round((v / 100) * 255) })"
    />
    <NSwitch :value="value.opacity !== null" @update:value="(v: boolean) => toggle('opacity', v)" />
  </OptionRow>
  <OptionRow v-bind="field('size')">
    <NInputNumber
      class="num"
      size="small"
      :min="320"
      :max="7680"
      :show-button="false"
      :update-value-on-input="false"
      :disabled="value.size === null"
      :value="value.size?.width ?? START.size.width"
      @update:value="
        (v: number | null) =>
          emit('change', {
            size: { height: START.size.height, ...value.size, width: num(v, START.size.width) }
          })
      "
    />
    <NInputNumber
      class="num"
      size="small"
      :min="240"
      :max="4320"
      :show-button="false"
      :update-value-on-input="false"
      :disabled="value.size === null"
      :value="value.size?.height ?? START.size.height"
      @update:value="
        (v: number | null) =>
          emit('change', {
            size: { width: START.size.width, ...value.size, height: num(v, START.size.height) }
          })
      "
    />
    <NSwitch :value="value.size !== null" @update:value="(v: boolean) => toggle('size', v)" />
  </OptionRow>
  <OptionRow v-bind="field('position')">
    <NInputNumber
      class="num"
      size="small"
      :min="-20000"
      :max="20000"
      :show-button="false"
      :update-value-on-input="false"
      :disabled="value.position === null"
      :value="value.position?.x ?? 0"
      @update:value="
        (v: number | null) =>
          emit('change', { position: { y: 0, ...value.position, x: num(v, 0) } })
      "
    />
    <NInputNumber
      class="num"
      size="small"
      :min="-20000"
      :max="20000"
      :show-button="false"
      :update-value-on-input="false"
      :disabled="value.position === null"
      :value="value.position?.y ?? 0"
      @update:value="
        (v: number | null) =>
          emit('change', { position: { x: 0, ...value.position, y: num(v, 0) } })
      "
    />
    <NSwitch
      :value="value.position !== null"
      @update:value="(v: boolean) => toggle('position', v)"
    />
  </OptionRow>
  <OptionRow v-bind="field('corner')">
    <NSelect
      class="select"
      size="small"
      :options="cornerOptions"
      :value="value.corner ?? 'none'"
      @update:value="
        (v: string) => emit('change', { corner: v === 'none' ? null : (v as McdkCorner) })
      "
    />
  </OptionRow>
</template>

<style scoped>
.color {
  width: 120px;
}

.slider {
  width: 160px;
}

.num {
  width: 84px;
}

.select {
  width: 140px;
}
</style>
