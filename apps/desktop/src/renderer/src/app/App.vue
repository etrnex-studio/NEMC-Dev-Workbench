<script setup lang="ts">
import { computed, defineAsyncComponent, shallowRef, watch, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  dateZhCN,
  NConfigProvider,
  NDialogProvider,
  NGlobalStyle,
  NMessageProvider,
  NNotificationProvider,
  zhCN,
  type NDateLocale,
  type NLocale
} from 'naive-ui'
import { useSettingsStore } from '../stores/settings.store'
import { applyTheme, applyUiTextSelection, naiveTheme } from '../theme/tokens'

const AppShell = defineAsyncComponent(() => import('../layouts/AppShell.vue'))

const settings = useSettingsStore()
const naiveLocale = shallowRef<{ readonly ui: NLocale; readonly date: NDateLocale }>({
  ui: zhCN,
  date: dateZhCN
})
watch(
  () => settings.locale,
  async (loc) => {
    if (loc === 'en-US') {
      const [{ default: ui }, { default: date }] = await Promise.all([
        import('naive-ui/es/locales/common/enUS'),
        import('naive-ui/es/locales/date/enUS')
      ])
      if (settings.locale === 'en-US') naiveLocale.value = { ui, date }
      return
    }
    naiveLocale.value = { ui: zhCN, date: dateZhCN }
  },
  { immediate: true }
)
// 设置已在挂载前读好（main.ts）；主题、文本选择模式或系统深浅色变化时立即生效
const theme = computed(() => naiveTheme(settings.activeTheme))
watchEffect(() => applyTheme(settings.activeTheme))
watchEffect(() => applyUiTextSelection(settings.uiTextSelection))

const route = useRoute()
/** 独立窗口的页面不需要外壳与账号会话；地址在窗口创建时就确定，首次渲染前即可判断。 */
const bare = computed(() => route.meta.bare === true || location.hash.startsWith('#/tools/'))

/** 窗口标题：独立窗口显示它的页面名（随语言变化），主窗口为应用名。 */
const { t } = useI18n()
const APP_NAME = 'NEMC Workbench'
watchEffect(() => {
  const key = route.meta.titleKey
  document.title = bare.value && key ? `${t(key)} - ${APP_NAME}` : APP_NAME
})
</script>

<template>
  <NConfigProvider
    :theme="theme.base"
    :theme-overrides="theme.overrides"
    :locale="naiveLocale.ui"
    :date-locale="naiveLocale.date"
  >
    <NGlobalStyle />
    <NMessageProvider>
      <!-- 通知只用于更新提示，放在右下角，不挡标题栏的窗口按钮 -->
      <NNotificationProvider placement="bottom-right" :max="3">
        <NDialogProvider>
          <RouterView v-if="bare" />
          <AppShell v-else />
        </NDialogProvider>
      </NNotificationProvider>
    </NMessageProvider>
  </NConfigProvider>
</template>
