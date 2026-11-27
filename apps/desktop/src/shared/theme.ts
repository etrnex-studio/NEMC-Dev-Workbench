/** 界面主题：三套配色，外加跟随系统（按系统的深浅色在深色与浅色之间选择）。 */
export const THEMES = ['dark', 'light', 'moss'] as const
export type ThemeName = (typeof THEMES)[number]

export const THEME_PREFERENCES = [...THEMES, 'system'] as const
export type ThemePreference = (typeof THEME_PREFERENCES)[number]

/** 偏好 → 实际使用的主题；systemDark 为系统当前是否处于深色模式。 */
export function resolveTheme(preference: ThemePreference, systemDark: boolean): ThemeName {
  if (preference !== 'system') return preference
  return systemDark ? 'dark' : 'light'
}
