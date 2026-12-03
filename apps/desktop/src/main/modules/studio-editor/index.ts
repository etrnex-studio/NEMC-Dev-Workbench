/** studio-editor 模块出口：多窗口编辑器平台与首批 JSON UI Design（ADR-0028）。 */
import { studioEditorRoutes } from './studio-editor.ipc'
import type { StudioEditorDeps } from './studio-editor.ports'
import { createStudioEditorService } from './studio-editor.service'

export type { ProjectEditorTarget, StudioEditorDeps } from './studio-editor.ports'
export type { StudioEditorService } from './studio-editor.service'

export function createStudioEditorModule(deps: StudioEditorDeps) {
  const service = createStudioEditorService(deps)
  return {
    service,
    routes: studioEditorRoutes(service),
    sendToWindow: service.sendToWindow,
    dispose: () => service.dispose()
  }
}
