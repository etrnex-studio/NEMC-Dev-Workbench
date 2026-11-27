import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { DataTableSortState } from 'naive-ui'
import type { Result } from '@workbench/shared'
import type { IncomeListRequest, IncomeListSort, Page } from '../../../../../shared/dto/income'
import { useLoader } from '../../../composables/use-request'

type SortOrder = 'ascend' | 'descend'

/** 收益查看列表：服务端分页（10/20/50）与排序；搜索时回到第一页。 */
export function useRemoteTable<T>(
  fetch: (query: IncomeListRequest) => Promise<Result<Page<T>>>,
  defaultSort: IncomeListSort
) {
  const { t } = useI18n()
  const page = ref(1)
  const pageSize = ref(10)
  const sort = ref<{ key: IncomeListSort; order: SortOrder } | null>({
    key: defaultSort,
    order: 'descend'
  })

  const rows = useLoader(() =>
    fetch({
      start: (page.value - 1) * pageSize.value,
      span: pageSize.value,
      ...(sort.value
        ? { sort: sort.value.key, order: sort.value.order === 'ascend' ? 'ASC' : 'DESC' }
        : {})
    })
  )

  const pagination = computed(() => ({
    page: page.value,
    pageSize: pageSize.value,
    pageSizes: [10, 20, 50],
    showSizePicker: true,
    showQuickJumper: true,
    itemCount: rows.data.value?.total ?? 0,
    prefix: ({ itemCount }: { itemCount?: number }) =>
      t('income.common.total', { n: itemCount ?? 0 }),
    onUpdatePage: (p: number) => {
      page.value = p
      void rows.load()
    },
    onUpdatePageSize: (size: number) => {
      pageSize.value = size
      page.value = 1
      void rows.load()
    }
  }))

  /** 列的受控排序状态。 */
  const sortOrderOf = (key: IncomeListSort): SortOrder | false =>
    sort.value?.key === key ? sort.value.order : false

  function onSorter(state: DataTableSortState | DataTableSortState[] | null): void {
    const s = Array.isArray(state) ? state[0] : state
    sort.value = s && s.order ? { key: s.columnKey as IncomeListSort, order: s.order } : null
    page.value = 1
    void rows.load()
  }

  function search(): void {
    page.value = 1
    void rows.load()
  }

  return { rows, pagination, sortOrderOf, onSorter, search }
}
