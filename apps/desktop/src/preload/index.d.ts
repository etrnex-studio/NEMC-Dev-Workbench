import type { WorkbenchBridge } from '../shared/ipc/contract'

declare global {
  interface Window {
    workbench: WorkbenchBridge
  }
}
