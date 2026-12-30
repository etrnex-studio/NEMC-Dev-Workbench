<script setup lang="ts">
/** 主题色卡选择器：基于真实主题色板渲染 4 套可视化微缩预览卡，支持“跟随系统”切换。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NSwitch } from 'naive-ui'
import { THEMES, type ThemeName, type ThemePreference } from '../../../../../shared/theme'
import StatusDot from '../../../components/base/StatusDot.vue'
import { THEME_SWATCHES } from '../../../theme/tokens'

const props = defineProps<{ value: ThemePreference }>()
const emit = defineEmits<{ change: [theme: ThemePreference] }>()
const { t } = useI18n()

const isSystem = computed(() => props.value === 'system')
const items = computed(() =>
  THEMES.map((key) => ({
    key,
    label: t(`settings.theme.${key}`),
    swatch: THEME_SWATCHES[key]
  }))
)

function pick(key: ThemeName): void {
  emit('change', key)
}

function toggleSystem(enabled: boolean): void {
  emit('change', enabled ? 'system' : 'dark')
}
</script>

<template>
  <div class="picker">
    <div class="picker__head">
      <span class="picker__label">{{ t('settings.theme.label') }}</span>
      <label class="picker__system">
        <span>{{ t('settings.theme.system') }}</span>
        <NSwitch :value="isSystem" size="small" @update:value="toggleSystem" />
      </label>
    </div>
    <div class="picker__grid" role="radiogroup" :aria-label="t('settings.theme.label')">
      <button
        v-for="item in items"
        :key="item.key"
        type="button"
        role="radio"
        class="swatch-card nw-pressable"
        :class="{ 'is-active nw-grad-frame nw-beam-top': value === item.key }"
        :aria-checked="value === item.key"
        @click="pick(item.key)"
      >
        <span
          class="swatch"
          :style="{ background: item.swatch.panel, borderColor: item.swatch.border }"
          aria-hidden="true"
        >
          <span class="swatch__side" :style="{ background: item.swatch.base }" />
          <span class="swatch__main">
            <span class="swatch__bar" :style="{ background: item.swatch.primary }" />
            <span
              class="swatch__card"
              :style="{ background: item.swatch.raised, borderColor: item.swatch.border }"
            />
          </span>
        </span>
        <span class="swatch-card__foot">
          <span class="swatch-card__name">{{ item.label }}</span>
          <StatusDot v-if="value === item.key" tone="success" />
        </span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.picker {
  display: grid;
  gap: var(--nw-sp-3);
}

.picker__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
}

.picker__label {
  font-size: var(--nw-fs-sm);
  font-weight: 600;
  color: var(--nw-text);
}

.picker__system {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-2);
  cursor: pointer;
}

.picker__grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--nw-sp-3);
}

.swatch-card {
  display: flex;
  flex-direction: column;
  gap: var(--nw-sp-2);
  padding: 10px;
  border-radius: var(--nw-radius-lg);
  color: var(--nw-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  overflow: hidden;
}

.swatch-card:not(.nw-grad-frame) {
  border: 1px solid var(--nw-border);
  background: var(--nw-bg-raised);
}

.swatch-card:not(.nw-grad-frame):hover {
  border-color: var(--nw-border-control);
}

.swatch-card:focus-visible {
  outline: 2px solid var(--nw-primary);
  outline-offset: 1px;
}

.swatch {
  display: flex;
  gap: 6px;
  height: 48px;
  padding: 6px;
  border: 1px solid transparent;
  border-radius: var(--nw-radius-md);
}

.swatch__side {
  width: 24%;
  border-radius: 3px;
}

.swatch__main {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.swatch__bar {
  width: 54%;
  height: 6px;
  border-radius: 2px;
}

.swatch__card {
  flex: 1;
  border: 1px solid transparent;
  border-radius: 3px;
}

.swatch-card__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-2);
  font-size: var(--nw-fs-xs);
  font-weight: 500;
}

.swatch-card__name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 720px) {
  .picker__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
