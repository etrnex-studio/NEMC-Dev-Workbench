/** Bedrock § 格式化代码解析与 Unicode 图集分页索引采集。 */
import type { JsonUiSceneLabel } from '../../../../../../../shared/dto/studio-editor'

export type RgbaTuple = readonly [number, number, number, number]

export interface FormattedChar {
  readonly ch: string
  readonly color: RgbaTuple
  readonly bold: boolean
  readonly italic: boolean
}

const MC_COLORS: Readonly<Record<string, readonly [number, number, number]>> = {
  '0': [0, 0, 0],
  '1': [0, 0, 170],
  '2': [0, 170, 0],
  '3': [0, 170, 170],
  '4': [170, 0, 0],
  '5': [170, 0, 170],
  '6': [255, 170, 0],
  '7': [170, 170, 170],
  '8': [85, 85, 85],
  '9': [85, 85, 255],
  a: [85, 255, 85],
  b: [85, 255, 255],
  c: [255, 85, 85],
  d: [255, 85, 255],
  e: [255, 255, 85],
  f: [255, 255, 255],
  g: [221, 214, 5],
  h: [227, 212, 209],
  i: [206, 202, 202],
  j: [68, 58, 59],
  m: [151, 22, 7],
  n: [180, 104, 77],
  p: [222, 177, 45],
  q: [17, 160, 54],
  s: [44, 186, 168],
  t: [33, 73, 123],
  u: [154, 92, 198]
}

export function pageKeyForChar(codePoint: number, fontType: string): string | null {
  if (codePoint < 0x20 || codePoint > 0xffff) return null
  if (fontType === 'rune' && codePoint <= 0xff) return 'ascii_sga'
  if (fontType === 'default' && codePoint <= 0x7e) return 'default8'
  return (codePoint >> 8).toString(16).toUpperCase().padStart(2, '0')
}

export function isPuaChar(codePoint: number): boolean {
  return codePoint >= 0xe000 && codePoint <= 0xf8ff
}

export function isGlyphFontType(fontType: string): boolean {
  return fontType === 'default' || fontType === 'unicode' || fontType === 'rune'
}

export function parseFormattedLines(text: string, baseColor: RgbaTuple): FormattedChar[][] {
  const lines: FormattedChar[][] = [[]]
  let color: RgbaTuple = baseColor
  let bold = false
  let italic = false
  const chars = [...text]
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i]
    if (ch === undefined || ch === '\r') continue
    if (ch === '\n') {
      lines.push([])
      continue
    }
    const nextCh = chars[i + 1]
    if (ch === '§' && nextCh !== undefined) {
      i += 1
      const code = nextCh.toLowerCase()
      const rgb = MC_COLORS[code]
      if (rgb) color = [rgb[0], rgb[1], rgb[2], baseColor[3]]
      else if (code === 'l') bold = true
      else if (code === 'o') italic = true
      else if (code === 'r') {
        color = baseColor
        bold = false
        italic = false
      }
      continue
    }
    const currentLine = lines[lines.length - 1]
    if (currentLine) currentLine.push({ ch, color, bold, italic })
  }
  return lines
}

export function collectNeededGlyphPages(labels: readonly JsonUiSceneLabel[]): string[] {
  const pages = new Set<string>()
  for (const label of labels) {
    const useAtlas = isGlyphFontType(label.fontType)
    for (const ch of label.text) {
      if (ch === '§' || ch === '\n' || ch === '\r') continue
      const cp = ch.codePointAt(0) ?? 0
      if (!useAtlas && !isPuaChar(cp)) continue
      const key = pageKeyForChar(cp, useAtlas ? label.fontType : 'unicode')
      if (key) pages.add(key)
    }
  }
  return [...pages].sort()
}
