/**
 * 界面文本的本地化。所有界面文字都经由这里，模板中不得直接写文本（ESLint 检查）。
 * zh-CN 为源语言；en-US 为机器翻译，界面上会提示“未经人工复审，不确定准确性”。
 */
import { createI18n } from 'vue-i18n'
import type { Locale } from '../../../shared/dto/settings'
import zhCN, { type MessageSchema } from './locales/zh-CN'

export const i18n = createI18n<[MessageSchema], Locale, false>({
  legacy: false,
  locale: 'zh-CN',
  fallbackLocale: 'zh-CN',
  messages: { 'zh-CN': zhCN } as Record<Locale, MessageSchema>
})

/** 机器翻译、尚未人工复审的语言。 */
export const MACHINE_TRANSLATED: readonly Locale[] = ['en-US']

const loadedLocales = new Set<Locale>(['zh-CN'])

export async function applyLocale(locale: Locale): Promise<void> {
  if (!loadedLocales.has(locale)) {
    if (locale === 'en-US') {
      const mod = await import('./locales/en-US')
      i18n.global.setLocaleMessage('en-US', mod.default)
      loadedLocales.add('en-US')
    }
  }
  i18n.global.locale.value = locale
  document.documentElement.lang = locale
}
