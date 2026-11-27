import { toRef, type Ref } from 'vue'
import type { ListingTabsView } from '../../../../../shared/dto/listing'
import { useListingTabsStore } from './listing-tabs.store'

/** 页面用到三级标签时调用：当前账号还没查询过（或上次失败）就查询，返回显示条件。 */
export function useListingTabs(): Readonly<Ref<ListingTabsView>> {
  const store = useListingTabsStore()
  void store.ensure()
  return toRef(store, 'visible')
}
