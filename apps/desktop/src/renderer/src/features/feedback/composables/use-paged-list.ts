import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Result } from '@workbench/shared'
import type { Page } from '../../../../../shared/dto/community'
import { useLoader } from '../../../composables/use-request'

/** 网页端表格没有每页条数选择器，固定 10 条。 */
export const PAGE_SIZE = 10

/** 远程分页的列表：搜索回到第一页，翻页保留筛选。 */
export function usePagedList<T>(call: (start: number, span: number) => Promise<Result<Page<T>>>) {
  const { t } = useI18n()
  const page = ref(1)
  const list = useLoader(() => call((page.value - 1) * PAGE_SIZE, PAGE_SIZE))
  const rows = computed(() => [...(list.data.value?.items ?? [])])

  const pagination = computed(() => ({
    page: page.value,
    pageSize: PAGE_SIZE,
    itemCount: list.data.value?.total ?? 0,
    showQuickJumper: true,
    prefix: ({ itemCount }: { itemCount?: number }) =>
      t('community.common.total', { n: itemCount ?? 0 }),
    onUpdatePage: (p: number) => {
      page.value = p
      void list.load()
    }
  }))

  function search(): void {
    page.value = 1
    void list.load()
  }

  return { rows, loading: list.loading, pagination, search, reload: () => void list.load() }
}
