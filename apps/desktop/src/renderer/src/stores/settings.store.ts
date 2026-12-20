import { defineStore } from 'pinia'
import { computed, ref, type Ref } from 'vue'
import { isOk, type Failure, type Result } from '@workbench/shared'
import type {
  AppSettings,
  AppSettingsPatch,
  Locale,
  UiTextSelectionMode
} from '../../../shared/dto/settings'
import { resolveTheme, type ThemeName, type ThemePreference } from '../../../shared/theme'
import { applyLocale } from '../i18n'
import { subscribe } from '../ipc/client'
import { invoke } from '../ipc/invoke'

/** 系统当前是否为深色模式；跟随系统时据此在深色与浅色之间选择。 */
function systemDark(): Ref<boolean> {
  const query = window.matchMedia('(prefers-color-scheme: dark)')
  const dark = ref(query.matches)
  query.addEventListener('change', (event) => void (dark.value = event.matches))
  return dark
}

/** 应用设置：主进程持久化，这里缓存并负责让设置在界面上生效。 */
export const useSettingsStore = defineStore('settings', () => {
  const settings = ref<AppSettings | null>(null)
  const failure = ref<Failure | null>(null)
  const locale = computed<Locale>(() => settings.value?.locale ?? 'zh-CN')
  const theme = computed<ThemePreference>(() => settings.value?.theme ?? 'dark')
  const uiTextSelection = computed<UiTextSelectionMode>(
    () => settings.value?.uiTextSelection ?? 'desktop'
  )
  const prefersDark = systemDark()
  /** 实际使用的主题：跟随系统时已换算成深色或浅色。 */
  const activeTheme = computed<ThemeName>(() => resolveTheme(theme.value, prefersDark.value))
  let subscribed = false

  async function adopt(next: AppSettings): Promise<void> {
    settings.value = next
    await applyLocale(next.locale)
  }

  async function accept(result: Result<AppSettings>): Promise<void> {
    if (isOk(result)) {
      await adopt(result.value)
      failure.value = null
    } else {
      failure.value = result
    }
  }

  async function load(): Promise<void> {
    // 设置在任一窗口保存后，各窗口（含日志窗口）都收到并同步
    if (!subscribed) {
      subscribed = true
      subscribe('settings:changed', (next) => void adopt(next))
    }
    await accept(await invoke('settings:get', null))
  }

  async function update(patch: AppSettingsPatch): Promise<void> {
    await accept(await invoke('settings:update', patch))
  }

  return { settings, failure, locale, theme, uiTextSelection, activeTheme, load, update }
})
