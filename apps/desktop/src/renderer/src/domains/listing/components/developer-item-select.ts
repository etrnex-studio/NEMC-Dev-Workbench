import type { ListingStatus } from '../../../../../shared/dto/listing'

/** 开发者自身模组候选条目，供跨功能组件下拉选择复用。 */
export interface DeveloperItemOption {
  readonly id: string
  readonly name: string
  readonly status?: ListingStatus
}

export interface DeveloperSelectOption {
  [key: string]: unknown
  value: string
  label: string
  name: string
  status?: ListingStatus
  manual: boolean
}

const NUMERIC_ID = /^\d+$/

/** 按 ID 去重合并两组候选，前者优先保留。 */
export function mergeDeveloperItems(
  primary: readonly DeveloperItemOption[],
  secondary: readonly DeveloperItemOption[]
): DeveloperItemOption[] {
  const seen = new Set<string>()
  const out: DeveloperItemOption[] = []
  for (const item of [...primary, ...secondary]) {
    if (!item.id || seen.has(item.id)) continue
    seen.add(item.id)
    out.push(item)
  }
  return out
}

/** 按关键词匹配模组 ID 或模组名称（忽略大小写）。 */
export function filterDeveloperItems(
  items: readonly DeveloperItemOption[],
  query: string
): DeveloperItemOption[] {
  const q = query.trim().toLowerCase()
  if (!q) return [...items]
  return items.filter(
    (item) => item.id.toLowerCase().includes(q) || item.name.toLowerCase().includes(q)
  )
}

/** 生成下拉候选：按 ID/名称过滤、保留当前选中值，并在输入纯数字 ID 且未命中时补充手动选项。 */
export function buildDeveloperItemOptions(
  items: readonly DeveloperItemOption[],
  input: {
    readonly query: string
    readonly selectedId: string
    readonly allowManualId: boolean
    readonly manualLabel: (id: string) => string
  }
): DeveloperSelectOption[] {
  const q = input.query.trim()
  const matched = filterDeveloperItems(items, q)
  const options: DeveloperSelectOption[] = matched.map((item) => ({
    value: item.id,
    label: item.name ? `${item.name} (${item.id})` : item.id,
    name: item.name,
    status: item.status,
    manual: false
  }))

  const hasId = (id: string): boolean => options.some((o) => o.value === id)

  if (input.allowManualId && NUMERIC_ID.test(q) && !hasId(q)) {
    options.push({
      value: q,
      label: input.manualLabel(q),
      name: '',
      manual: true
    })
  }

  const selected = input.selectedId.trim()
  if (selected && !hasId(selected)) {
    const known = items.find((item) => item.id === selected)
    options.unshift({
      value: selected,
      label: known?.name ? `${known.name} (${selected})` : selected,
      name: known?.name ?? '',
      status: known?.status,
      manual: !known
    })
  }

  return options
}
