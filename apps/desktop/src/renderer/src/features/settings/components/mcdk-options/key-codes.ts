/** 按键与网易 ModAPI KeyBoardType 键码（与 Windows 虚拟键码一致）的对应：由 KeyboardEvent.code 换算。 */

const NAMED: Readonly<Record<string, readonly [number, string]>> = {
  Space: [32, 'Space'],
  Enter: [13, 'Enter'],
  Tab: [9, 'Tab'],
  Backquote: [192, '`'],
  Minus: [189, '-'],
  Equal: [187, '='],
  BracketLeft: [219, '['],
  BracketRight: [221, ']'],
  Backslash: [220, '\\'],
  Semicolon: [186, ';'],
  Quote: [222, "'"],
  Comma: [188, ','],
  Period: [190, '.'],
  Slash: [191, '/'],
  ArrowLeft: [37, '←'],
  ArrowUp: [38, '↑'],
  ArrowRight: [39, '→'],
  ArrowDown: [40, '↓'],
  Insert: [45, 'Insert'],
  Home: [36, 'Home'],
  End: [35, 'End'],
  PageUp: [33, 'PageUp'],
  PageDown: [34, 'PageDown']
}

const RANGES: readonly (readonly [RegExp, number, (n: string) => string])[] = [
  [/^Key([A-Z])$/, 65, (c) => c],
  [/^Digit(\d)$/, 48, (d) => d],
  [/^Numpad(\d)$/, 96, (d) => `Num ${d}`],
  [/^F(\d{1,2})$/, 111, (n) => `F${n}`]
]

/** KeyboardEvent.code → 键码；不支持的键（修饰键等）为 null。 */
export function codeOf(code: string): number | null {
  const named = NAMED[code]
  if (named) return named[0]
  for (const [pattern, base] of RANGES) {
    const m = pattern.exec(code)?.[1]
    if (!m) continue
    if (base === 111) return Number(m) >= 1 && Number(m) <= 12 ? base + Number(m) : null
    return base + (/\d/.test(m) ? Number(m) : m.charCodeAt(0) - 65)
  }
  return null
}

/** 键码 → 显示的按键名。 */
export function nameOf(keyCode: number): string {
  for (const [code, name] of Object.values(NAMED)) if (code === keyCode) return name
  if (keyCode >= 65 && keyCode <= 90) return String.fromCharCode(keyCode)
  if (keyCode >= 48 && keyCode <= 57) return String(keyCode - 48)
  if (keyCode >= 96 && keyCode <= 105) return `Num ${keyCode - 96}`
  if (keyCode >= 112 && keyCode <= 123) return `F${keyCode - 111}`
  return `#${keyCode}`
}
