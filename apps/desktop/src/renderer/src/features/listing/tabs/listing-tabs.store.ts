import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { isOk } from '@workbench/shared'
import type { ListingTabsView } from '../../../../../shared/dto/listing'
import { useSessionStore } from '../../../stores/session.store'
import { listingApi } from '../../../domains/listing/listing-api'

const HIDDEN: ListingTabsView = { combos: false, persona: false }

/** 三级标签的显示条件：每个账号查询一次；切换账号时清空并为新账号重新查询，失败的下次再试。 */
export const useListingTabsStore = defineStore('listing-tabs', () => {
  const session = useSessionStore()
  const visible = ref<ListingTabsView>(HIDDEN)
  // 已经查询（或正在查询）的账号
  let queried: string | null = null

  async function ensure(): Promise<void> {
    const account = session.view?.activeId ?? null
    if (!account || queried === account) return
    queried = account
    const result = await listingApi.tabs()
    if (queried !== account) return
    if (isOk(result)) visible.value = result.value
    else queried = null
  }

  watch(
    () => session.view?.activeId,
    () => {
      visible.value = HIDDEN
      queried = null
      void ensure()
    }
  )

  return { visible, ensure }
})
