/** 上架管理的文本处理：运营配置文案的占位符、资源类别名称与规则说明链接。 */

/** 运营配置文案中的 {{name}} 占位符。 */
export function fillTemplate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match
  )
}

/** 资源类别码 → 文本键；mc_consts 没有下发名称时用它兜底。 */
const TYPE_KEYS: Readonly<Record<number, string>> = {
  1: 'map',
  2: 'addon',
  3: 'texture',
  4: 'skin',
  5: 'gift',
  6: 'lobby',
  7: 'persona',
  9: 'prerequisite'
}

export const FILTER_TYPES = [1, 2, 3, 4, 5, 6, 7] as const
export const PREREQUISITE_TYPE = 9

export function typeLabel(
  type: number,
  names: Readonly<Record<number, string>>,
  t: (key: string) => string
): string {
  const key = TYPE_KEYS[type]
  return (key ? t(`listing.types.${key}`) : '') || names[type] || String(type)
}

/** 开发者文档中的规则说明（公开页面）。 */
export const GUIDE_LINKS = {
  pricing:
    'https://mc.163.com/dev/mcmanual/mc-dev/mcguide/35-%E4%B8%8A%E6%9E%B6%E4%B8%8E%E5%85%A5%E9%A9%BB/%E8%AF%BE%E7%A8%8B02-%E8%B5%84%E6%BA%90%E5%AE%9A%E4%BB%B7%E8%A7%84%E5%88%99%E8%AF%B4%E6%98%8E.html',
  suggest:
    'https://mc.163.com/dev/mcmanual/mc-dev/mcguide/35-%E4%B8%8A%E6%9E%B6%E4%B8%8E%E5%85%A5%E9%A9%BB/%E8%AF%BE%E7%A8%8B03-%E7%BB%84%E4%BB%B6%E4%B8%8A%E6%9E%B6%E7%9A%84%E8%A7%84%E8%8C%83%E5%8F%8A%E8%BF%87%E5%AE%A1%E6%94%BB%E7%95%A5.html?catalog=1',
  memory:
    'https://mc.163.com/dev/mcmanual/mc-dev/mcguide/36-%E5%AE%A1%E6%A0%B8%E4%B8%8E%E4%B8%8B%E6%9E%B6/%E8%AF%BE%E7%A8%8B04-%E6%A8%A1%E7%BB%84%E6%80%A7%E8%83%BD%E8%BF%9D%E8%A7%84%E5%8F%8A%E5%A4%84%E7%BD%9A%E7%BB%86%E5%88%99.html?key=450M&docindex=1&type=0'
} as const
