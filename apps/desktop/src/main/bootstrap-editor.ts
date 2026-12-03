/** 组合根的编辑器部分：连接多窗口池、UtilityProcess 离线引擎、文件监听、项目与只读开发包路径。 */
import { resolve } from 'node:path'
import { isOk, ok, type Result } from '@workbench/shared'
import { createEditorWorkerHost } from './infra/editor-worker-host'
import { createFileWatcher } from './infra/file-watcher'
import { createHtmlPreviewCapturer } from './infra/html-preview-capture'
import type { Logger } from './infra/logger'
import { openPath, revealPath } from './infra/shell-paths'
import type { ProjectsService } from './modules/projects'
import { createStudioEditorModule, type ProjectEditorTarget } from './modules/studio-editor'
import { createEditorWindows } from './windows/editor-windows'
import type { RendererEntry } from './windows/main-window'

export interface StudioEditorBootstrapPorts {
  readonly entry: RendererEntry
  readonly projects: ProjectsService
  readonly currentDevPackPath: () => Promise<string | null>
  readonly onWindowClosed?: (windowId: string) => void
  readonly logger: Logger
}

export function createStudioEditor(p: StudioEditorBootstrapPorts) {
  async function projectOf(projectId: string): Promise<Result<ProjectEditorTarget>> {
    const res = await p.projects.packsOf(projectId)
    if (!isOk(res)) return res
    const packs = res.value.packs.map((pack) => ({
      kind: pack.kind,
      path: resolve(res.value.dir, pack.path),
      name: pack.name
    }))
    return ok({ id: projectId, name: res.value.name, dir: res.value.dir, packs })
  }

  return createStudioEditorModule({
    windows: createEditorWindows(p.entry),
    worker: createEditorWorkerHost(p.logger),
    watcher: createFileWatcher(),
    projectOf,
    currentDevPackPath: p.currentDevPackPath,
    openPath,
    revealPath,
    captureHtmlPreview: createHtmlPreviewCapturer(),
    onWindowClosed: p.onWindowClosed,
    logger: p.logger
  })
}
