<script setup lang="ts">
import { computed, onMounted, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  dateEnUS,
  dateZhCN,
  enUS,
  NConfigProvider,
  NDialogProvider,
  NGlobalStyle,
  NMessageProvider,
  NNotificationProvider,
  zhCN
} from 'naive-ui'
import AppShell from '../layouts/AppShell.vue'
import { useSessionStore } from '../stores/session.store'
import { useSettingsStore } from '../stores/settings.store'
import { applyTheme, naiveTheme } from '../theme/tokens'

const settings = useSettingsStore()
const naiveLocale = computed(() =>
  settings.locale === 'en-US' ? { ui: enUS, date: dateEnUS } : { ui: zhCN, date: dateZhCN }
)
// 设置已在挂载前读好（main.ts）；主题切换或系统深浅色变化时立即换肤
const theme = computed(() => naiveTheme(settings.activeTheme))
watchEffect(() => applyTheme(settings.activeTheme))

const session = useSessionStore()
const route = useRoute()
/** 独立窗口的页面不需要外壳与账号会话；地址在窗口创建时就确定，首次渲染前即可判断。 */
const bare = computed(() => route.meta.bare === true || location.hash.startsWith('#/tools/'))

onMounted(() => {
  if (!bare.value) void session.init()
})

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
