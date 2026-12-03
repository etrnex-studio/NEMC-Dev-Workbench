/** studio-editor 模块的外部依赖端口类型（由组合根 bootstrap-editor.ts 注入）。 */
import type { Result } from '@workbench/shared'
import type { HtmlPreviewCaptureInput } from '../../infra/html-preview-capture'
import type { EditorWorkerHost } from '../../infra/editor-worker-host'
import type { FileWatcherPort } from '../../infra/file-watcher'
import type { Logger } from '../../infra/logger'
import type { EditorWindowsPort } from '../../windows/editor-windows'

interface ProjectPackSummary {
  readonly kind: 'behavior' | 'resource' | 'unknown'
  readonly path: string
  readonly name: string
}

export interface ProjectEditorTarget {
  readonly id: string
  readonly name: string
  readonly dir: string
  readonly packs: readonly ProjectPackSummary[]
}

export interface StudioEditorDeps {
  readonly windows: EditorWindowsPort
  readonly worker: EditorWorkerHost
  readonly watcher: FileWatcherPort
  readonly projectOf: (projectId: string) => Promise<Result<ProjectEditorTarget>>
  readonly currentDevPackPath: () => Promise<string | null>
  readonly openPath: (filePath: string) => Promise<void>
  readonly revealPath: (filePath: string) => void
  readonly captureHtmlPreview?: (input: HtmlPreviewCaptureInput) => Promise<string | null>
  readonly onWindowClosed?: (windowId: string) => void
  readonly logger: Logger
}
