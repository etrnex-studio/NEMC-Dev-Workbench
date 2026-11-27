import { describe, expect, it } from 'vitest'
import { resolveTheme, THEMES } from '../../../../shared/theme'
import { WINDOW_CHROME } from '../../../../shared/window-chrome'
import type { ThemeColors } from './dark'
import { PALETTES } from './palettes'

/** WCAG 2.x 对比度，只接受 #rrggbb。 */
function contrast(a: string, b: string): number {
  const luminance = (hex: string): number => {
    const [r = 0, g = 0, bl = 0] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    const lin = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(bl)
  }
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

type Key = keyof ThemeColors
/** [前景, 背景列表, 最低对比度]：正文 4.5，次要文字 3。 */
const PAIRS: readonly [Key, readonly Key[], number][] = [
  ['text', ['bgBase', 'bgPanel', 'bgRaised', 'bgOverlay', 'bgStrong'], 4.5],
  ['text2', ['bgBase', 'bgPanel', 'bgRaised', 'bgOverlay'], 4.5],
  ['text3', ['bgBase', 'bgPanel', 'bgRaised', 'bgOverlay', 'bgStrong'], 3],
  ['onPrimary', ['primary'], 4.5],
  ['onFind', ['findCurrent'], 4.5],
  ['link', ['bgPanel', 'bgRaised'], 4.5],
  ['primary', ['bgPanel', 'bgRaised'], 3],
  ...(['success', 'info', 'warning', 'error', 'purple', 'cyan', 'gold'] as const).map(
    (k): [Key, Key[], number] => [k, ['bgPanel', 'bgRaised'], 3]
  ),
  // 日志正文在 bgPanel 上，文档代码块在 bgBase 上
  ...(['logStamp', 'logNumber', 'logString', 'logRepr'] as const).map((k): [Key, Key[], number] => [
    k,
    ['bgPanel'],
    4.5
  ]),
  ...(
    [
      'codeKeyword',
      'codeString',
      'codeNumber',
      'codeComment',
      'codeTitle',
      'codeBuiltIn',
      'codeMeta'
    ] as const
  ).map((k): [Key, Key[], number] => [k, ['bgBase'], 4.5]),
  ['docServer', ['bgRaised'], 4.5],
  ['docClient', ['bgRaised'], 4.5]
]

describe('主题配色', () => {
  it('各主题的键与深色主题完全一致', () => {
    const keys = Object.keys(PALETTES.dark.colors).sort()
    for (const name of THEMES) expect(Object.keys(PALETTES[name].colors).sort(), name).toEqual(keys)
  })

  it.each(THEMES)('%s 主题的文字对比度达标', (name) => {
    const c = PALETTES[name].colors
    const low = PAIRS.flatMap(([fg, bgs, min]) =>
      bgs.map((bg) => [`${fg}/${bg}`, contrast(c[fg], c[bg]), min] as const)
    ).filter(([, ratio, min]) => ratio < min)
    expect(low).toEqual([])
  })

  it('标题栏与窗口底色取自同一套原生窗口配色', () => {
    for (const name of THEMES) {
      const c = PALETTES[name].colors
      const chrome = WINDOW_CHROME.colors[name]
      expect([c.bgBase, c.bgPanel, c.text]).toEqual([
        chrome.titleBarColor,
        chrome.backgroundColor,
        chrome.symbolColor
      ])
    }
  })

  it('跟随系统时在深色与浅色之间选择', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('moss', false)).toBe('moss')
  })
})
