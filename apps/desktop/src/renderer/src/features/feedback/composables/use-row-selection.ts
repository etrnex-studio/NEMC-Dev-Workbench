import { computed, ref, type Ref } from 'vue'
import type { DataTableColumns } from 'naive-ui'

/** 行内的图片、按钮等自己处理点击，不切换选中。 */
const INTERACTIVE = 'button, a, input, textarea, img'

/**
 * 列表行的选中：单击一行打开详情侧栏，再次单击收起；列表刷新后按标识重新取这一行。
 * 侧栏打开时表格变窄，只保留 compactKeys 里的列，其余信息在侧栏里都有。
 */
export function useRowSelection<T>(
  rows: Ref<readonly T[]>,
  keyOf: (row: T) => string,
  compactKeys: readonly string[]
) {
  const selected = ref<string | null>(null)
  const current = computed(() => rows.value.find((r) => keyOf(r) === selected.value) ?? null)

  const rowProps = (row: T) => ({
    class: keyOf(row) === selected.value ? 'is-selected' : '',
    style: { cursor: 'pointer' },
    onClick: (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest(INTERACTIVE)) return
      if (typeof window !== 'undefined' && window.getSelection()?.toString().trim()) return
      selected.value = selected.value === keyOf(row) ? null : keyOf(row)
    }
  })

  const columnsFor = (all: DataTableColumns<T>): DataTableColumns<T> =>
    current.value ? all.filter((c) => 'key' in c && compactKeys.includes(String(c.key))) : all

  return {
    current,
    /** 选中行的标识；侧栏据此切换内容。 */
    key: computed(() => selected.value),
    rowProps,
    columnsFor,
    close: () => void (selected.value = null)
  }
}
