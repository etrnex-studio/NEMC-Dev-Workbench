import { ref, shallowRef } from 'vue'
import { useRequest } from '../../../composables/use-request'
import { listingApi } from '../../../domains/listing/listing-api'

export interface PickerItem {
  readonly id: string
  readonly name: string
  /** 平台资源类别（pri_type）。 */
  readonly category: number
}

const PAGE_SIZE = 20

/** 关联平台组件时选择当前账号的组件：按名称或 ID 搜索上架列表的第一页。 */
export function useComponentPicker() {
  const { run } = useRequest()
  const keyword = ref('')
  const items = shallowRef<readonly PickerItem[]>([])
  const loading = ref(false)

  async function search(): Promise<void> {
    loading.value = true
    try {
      const query = {
        start: 0,
        span: PAGE_SIZE,
        keyword: keyword.value.trim(),
        statuses: [],
        types: [],
        playPlan: null,
        sort: null
      }
      const page = await run(() => listingApi.list(query))
      items.value = page
        ? page.items.map((row) => ({ id: row.id, name: row.name, category: row.type }))
        : []
    } finally {
      loading.value = false
    }
  }

  return { keyword, items, loading, search }
}
