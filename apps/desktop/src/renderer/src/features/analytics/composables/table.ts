import { computed, h, ref, type VNodeChild } from 'vue'
import { useI18n } from 'vue-i18n'
import { NTooltip, type DataTableColumn } from 'naive-ui'
import { Info } from 'lucide-vue-next'

type Cell = string | number

interface ColumnOptions<T> {
  readonly render?: (row: T) => VNodeChild
  readonly hint?: string
  readonly sortable?: boolean
  readonly width?: number
  readonly ellipsis?: boolean
}

const compare = (a: Cell, b: Cell): number =>
  typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b))

function titleWithHint(title: string, hint: string): () => VNodeChild {
  return () =>
    h('span', null, [
      title,
      h(NTooltip, null, {
        trigger: () =>
          h(Info, { size: 13, style: 'margin-left: var(--nw-sp-1); vertical-align: -2px' }),
        default: () => hint
      })
    ])
}

/** 表格列：标题即键，默认可排序（前端排序），可带标题提示。 */
export function column<T>(
  title: string,
  read: (row: T) => Cell,
  options: ColumnOptions<T> = {}
): DataTableColumn<T> {
  return {
    title: options.hint ? titleWithHint(title, options.hint) : title,
    key: title,
    minWidth: options.width ?? 96,
    ellipsis: options.ellipsis ? { tooltip: true } : undefined,
    sorter: options.sortable === false ? undefined : (a: T, b: T) => compare(read(a), read(b)),
    render: options.render ?? ((row: T) => String(read(row)))
  }
}

/** 前端分页：每页 10 条，数据变化时回到第一页。 */
export function useLocalPager(pageSize = 10) {
  const { t } = useI18n()
  const page = ref(1)
  const pagination = computed(() => ({
    page: page.value,
    pageSize,
    showQuickJumper: true,
    prefix: ({ itemCount }: { itemCount?: number }) =>
      t('analytics.common.total', { n: itemCount ?? 0 }),
    onUpdatePage: (p: number) => void (page.value = p)
  }))
  return { pagination, reset: () => void (page.value = 1) }
}
