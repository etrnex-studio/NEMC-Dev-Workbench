/** .mcwb/workbench.json 各字段的上限；导入时按同样的上限截断，保证写出的文件能被再次读取。 */
export const WORKBENCH_LIMITS = {
  name: 64,
  description: 500,
  packs: 20,
  bindings: 20,
  tags: 20,
  tag: 32,
  relations: 50,
  /** 每个组件的 UUID 改写表（每个包的 header 与各模块）。 */
  uuids: 200
} as const

/** 预设渐变封面的套数，颜色在界面的主题 token 中。 */
export const COVER_PRESETS = 8

/** 按码点计算长度，汉字与表情都算一个字符。 */
export function textLength(text: string): number {
  return [...text].length
}

/** 按码点截断。 */
export function clampText(text: string, max: number): string {
  const chars = [...text]
  return chars.length > max ? chars.slice(0, max).join('') : text
}

/** 去掉首尾空白、空项与重复项，并截到上限。 */
export function cleanTags(tags: readonly string[]): string[] {
  const out: string[] = []
  for (const raw of tags) {
    const tag = clampText(raw.trim(), WORKBENCH_LIMITS.tag).trim()
    if (tag && !out.includes(tag)) out.push(tag)
    if (out.length >= WORKBENCH_LIMITS.tags) break
  }
  return out
}
