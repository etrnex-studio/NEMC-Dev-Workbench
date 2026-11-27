/** 上架与资源管理外框的 IPC 契约：三级标签的显示条件。 */
import type { ListingTabsView } from '../../dto/listing'

export interface ShellContract {
  'listing-shell:tabs': { request: null; response: ListingTabsView }
}

export const SHELL_CHANNELS = [
  'listing-shell:tabs'
] as const satisfies readonly (keyof ShellContract)[]
