<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCard, NTab, NTabs, NTag } from 'naive-ui'
import {
  UI_TEXT_SELECTION_MODES,
  type Locale,
  type UiTextSelectionMode
} from '../../../../../shared/dto/settings'
import type { ThemePreference } from '../../../../../shared/theme'
import HelpTip from '../../../components/base/HelpTip.vue'
import TranslationNotice from '../../../components/base/TranslationNotice.vue'
import { MACHINE_TRANSLATED } from '../../../i18n'
import { useSettingsStore } from '../../../stores/settings.store'
import ThemeSwatchPicker from './ThemeSwatchPicker.vue'

const { t } = useI18n()
const settings = useSettingsStore()

const languageOptions = computed(() => [
  { value: 'zh-CN' as Locale, label: t('settings.language.zh') },
  { value: 'en-US' as Locale, label: t('settings.language.en') }
])
const onLanguage = (locale: string): Promise<void> => settings.update({ locale: locale as Locale })

const onTheme = (theme: ThemePreference): Promise<void> => settings.update({ theme })

const selectionOptions = computed(() =>
  UI_TEXT_SELECTION_MODES.map((value) => ({ value, label: t(`settings.textSelection.${value}`) }))
)
const onSelection = (mode: string): Promise<void> =>
  settings.update({ uiTextSelection: mode as UiTextSelectionMode })
</script>

<template>
  <div class="general-panel">
    <NCard size="small">
      <ThemeSwatchPicker :value="settings.theme" @change="onTheme" />
    </NCard>

    <NCard size="small" class="pref-card" content-style="padding: 0">
      <div class="pref-row">
        <div class="pref-row__label">
          <span>{{ t('settings.language.label') }}</span>
          <NTag
            v-if="MACHINE_TRANSLATED.includes(settings.locale)"
            size="tiny"
            :bordered="false"
            type="warning"
          >
            {{ t('settings.language.machineTag') }}
          </NTag>
        </div>
        <NTabs
          :value="settings.locale"
          type="segment"
          size="small"
          class="pref-row__seg"
          @update:value="onLanguage"
        >
          <NTab v-for="opt in languageOptions" :key="opt.value" :name="opt.value">
            {{ opt.label }}
          </NTab>
        </NTabs>
      </div>
      <div v-if="MACHINE_TRANSLATED.includes(settings.locale)" class="pref-notice">
        <TranslationNotice />
      </div>
      <div class="pref-row">
        <div class="pref-row__label">
          <span>{{ t('settings.textSelection.label') }}</span>
          <HelpTip :text="t('settings.textSelection.help')" />
        </div>
        <NTabs
          :value="settings.uiTextSelection"
          type="segment"
          size="small"
          class="pref-row__seg"
          @update:value="onSelection"
        >
          <NTab v-for="opt in selectionOptions" :key="opt.value" :name="opt.value">
            {{ opt.label }}
          </NTab>
        </NTabs>
      </div>
    </NCard>
  </div>
</template>

<style scoped>
.general-panel {
  display: grid;
  gap: var(--nw-sp-4);
}

.pref-card {
  overflow: hidden;
}

.pref-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
  padding: 13px var(--nw-sp-4);
}

.pref-row + .pref-row,
.pref-notice + .pref-row {
  border-top: 1px solid var(--nw-border);
}

.pref-row__label {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
  font-size: var(--nw-fs-sm);
  font-weight: 500;
  color: var(--nw-text);
}

.pref-row__seg {
  width: auto;
}

.pref-notice {
  padding: 0 var(--nw-sp-4) var(--nw-sp-3);
}
</style>
