/** storage 模块的 IPC 契约：存储根目录的位置、占用、迁移与清理；新位置只能经系统对话框选择。 */
import type { StorageCleanable, StorageOverview } from '../../dto/storage'

export interface StorageContract {
  'storage:overview': { request: null; response: StorageOverview }
  /** 经对话框选择新位置，并把测试数据迁移过去。 */
  'storage:choose-root': { request: null; response: StorageOverview }
  /** 迁回资源库。 */
  'storage:reset-root': { request: null; response: StorageOverview }
  'storage:clean': {
    request: { category: StorageCleanable }
    response: StorageOverview
  }
  'storage:open-folder': { request: null; response: null }
}

export const STORAGE_CHANNELS = [
  'storage:overview',
  'storage:choose-root',
  'storage:reset-root',
  'storage:clean',
  'storage:open-folder'
] as const satisfies readonly (keyof StorageContract)[]
