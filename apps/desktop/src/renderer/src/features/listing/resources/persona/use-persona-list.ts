import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { DataTableSortState } from 'naive-ui'
import type { PersonaSortKey, ResourceSortOrder } from '../../../../../../shared/dto/resources'
import { useLoader } from '../../../../composables/use-request'
import { personaApi } from '../resources-api'

const SORT_KEYS: readonly PersonaSortKey[] = ['id', 'name', 'recommended', 'createdAt', 'status']
type Status = '' | 'online' | 'accept' | 'reviewing' | 'init'

/** 个性化皮肤列表：搜索条件、分页与远程排序。 */
export function usePersonaList() {
  const { t } = useI18n()
  const form = reactive({ id: '', name: '', status: null as Status | null })
  const applied = ref({ id: '', name: '', status: '' as Status })
  const page = ref(1)
  const span = ref(10)
  const sort = ref<{ key: PersonaSortKey; order: ResourceSortOrder } | undefined>()

  const rows = useLoader(() =>
    personaApi.list({
      ...applied.value,
      start: (page.value - 1) * span.value,
      span: span.value,
      sort: sort.value
    })
  )

  function search(): void {
    applied.value = { id: form.id.trim(), name: form.name.trim(), status: form.status ?? '' }
    page.value = 1
    void rows.load()
  }

  function reset(): void {
    Object.assign(form, { id: '', name: '', status: null })
    search()
  }

  function onSorter(state: DataTableSortState | null): void {
    const key = SORT_KEYS.find((k) => k === state?.columnKey)
    sort.value =
      key && state?.order ? { key, order: state.order === 'ascend' ? 'ASC' : 'DESC' } : undefined
    void rows.load()
  }

  const pagination = computed(() => ({
    page: page.value,
    pageSize: span.value,
    itemCount: rows.data.value?.total ?? 0,
    showQuickJumper: true,
    showSizePicker: true,
    pageSizes: [10, 20, 50],
    prefix: ({ itemCount }: { itemCount?: number }) =>
      t('resources.common.total', { n: itemCount ?? 0 }),
    onUpdatePage: (p: number) => {
      page.value = p
      void rows.load()
    },
    onUpdatePageSize: (size: number) => {
      span.value = size
      page.value = 1
      void rows.load()
    }
  }))

  const statusOptions = computed(() =>
    (['online', 'accept', 'reviewing', 'init'] as const).map((value) => ({
      value,
      label: t(`resources.status.persona.${value}`)
    }))
  )

  return { form, rows, search, reset, onSorter, pagination, statusOptions }
}
