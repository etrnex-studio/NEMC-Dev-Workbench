<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCard, NForm, NFormItem, NRadio, NRadioGroup, NSpace, NTag } from 'naive-ui'
import {
  UI_TEXT_SELECTION_MODES,
  type Locale,
  type UiTextSelectionMode
} from '../../../../../shared/dto/settings'
import { THEME_PREFERENCES, type ThemePreference } from '../../../../../shared/theme'
import HelpTip from '../../../components/base/HelpTip.vue'
import TranslationNotice from '../../../components/base/TranslationNotice.vue'
import { MACHINE_TRANSLATED } from '../../../i18n'
import { useSettingsStore } from '../../../stores/settings.store'

const { t } = useI18n()
const settings = useSettingsStore()

const options = computed(() => [
  { value: 'zh-CN' as Locale, label: t('settings.language.zh') },
  { value: 'en-US' as Locale, label: t('settings.language.en') }
])
const onChange = (locale: Locale): Promise<void> => settings.update({ locale })

const themeOptions = computed(() =>
  THEME_PREFERENCES.map((value) => ({ value, label: t(`settings.theme.${value}`) }))
)
const onTheme = (theme: ThemePreference): Promise<void> => settings.update({ theme })

const selectionOptions = computed(() =>
  UI_TEXT_SELECTION_MODES.map((value) => ({ value, label: t(`settings.textSelection.${value}`) }))
)
const onSelection = (uiTextSelection: UiTextSelectionMode): Promise<void> =>
  settings.update({ uiTextSelection })
</script>

<template>
  <NCard>
    <NForm label-placement="left" label-width="auto" class="form">
      <NFormItem :label="t('settings.language.label')" :show-feedback="false">
        <NSpace vertical>
          <NRadioGroup :value="settings.locale" @update:value="onChange">
            <NSpace>
              <NRadio v-for="option in options" :key="option.value" :value="option.value">
                {{ option.label }}
                <NTag v-if="MACHINE_TRANSLATED.includes(option.value)" size="tiny" type="warning">
                  {{ t('settings.language.machineTag') }}
                </NTag>
              </NRadio>
            </NSpace>
          </NRadioGroup>
          <TranslationNotice v-if="MACHINE_TRANSLATED.includes(settings.locale)" />
        </NSpace>
      </NFormItem>
      <NFormItem :label="t('settings.theme.label')" :show-feedback="false">
        <NRadioGroup :value="settings.theme" @update:value="onTheme">
          <NSpace>
            <NRadio v-for="option in themeOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </NRadio>
          </NSpace>
        </NRadioGroup>
      </NFormItem>
      <NFormItem :label="t('settings.textSelection.label')" :show-feedback="false">
        <NSpace align="center">
          <NRadioGroup :value="settings.uiTextSelection" @update:value="onSelection">
            <NSpace>
              <NRadio v-for="option in selectionOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </NRadio>
            </NSpace>
          </NRadioGroup>
          <HelpTip :text="t('settings.textSelection.help')" />
        </NSpace>
      </NFormItem>
    </NForm>
  </NCard>
</template>

<style scoped>
.form {
  display: grid;
  gap: var(--nw-sp-3);
}
</style>
