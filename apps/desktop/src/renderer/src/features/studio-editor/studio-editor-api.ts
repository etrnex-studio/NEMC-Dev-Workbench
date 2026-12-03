/** 编辑器平台 IPC 调用层：渲染进程只经由这里访问主进程 studio-editor 通道。 */
import type {
  EditorCloseDecision,
  EditorCloseRequestedEvent,
  EditorExternalChangeEvent,
  EditorMockupChangedEvent,
  EditorSceneChangedEvent,
  EditorWindowChangedEvent,
  JsonUiMutationInput,
  JsonUiRenderQuery
} from '../../../../shared/dto/studio-editor'
import { subscribe } from '../../ipc/client'
import { invoke } from '../../ipc/invoke'

export type RenderParams = Omit<JsonUiRenderQuery, 'target' | 'skipRaster'>

export const studioEditorApi = {
  windowState: (windowId: string) => invoke('studio-editor:window-state', { windowId }),
  openFile: (input: {
    readonly windowId: string
    readonly projectId: string
    readonly filePath: string
    readonly initialSelectedPath?: string
  }) => invoke('studio-editor:open-file', input),
  createUiFile: (input: {
    readonly windowId: string
    readonly projectId: string
    readonly packRoot: string
    readonly fileName: string
    readonly namespace: string
    readonly template?: 'panel' | 'base_screen' | 'dialog'
  }) => invoke('studio-editor:create-ui-file', input),
  createProjectFile: (input: {
    readonly projectId: string
    readonly kind: 'json_config' | 'python_script'
    readonly fileName: string
  }) => invoke('studio-editor:create-project-file', input),
  activateTab: (windowId: string, tabId: string | null) =>
    invoke('studio-editor:tab-activate', { windowId, tabId }),
  closeTab: (windowId: string, tabId: string, force = false) =>
    invoke('studio-editor:tab-close', { windowId, tabId, force }),
  detachTab: (windowId: string, tabId: string) =>
    invoke('studio-editor:tab-detach', { windowId, tabId }),
  mergeTab: (fromWindowId: string, toWindowId: string, tabId: string) =>
    invoke('studio-editor:tab-merge', { fromWindowId, toWindowId, tabId }),
  renderJsonUi: (params: RenderParams) =>
    invoke('studio-editor:jsonui-render', { ...params, skipRaster: true }),
  previewJsonUiNode: (params: RenderParams & { readonly nodePath: string }) =>
    invoke('studio-editor:jsonui-node-preview', params),
  mutateJsonUi: (
    params: RenderParams & {
      readonly mutation: JsonUiMutationInput
      readonly targetFile?: string
    }
  ) => invoke('studio-editor:jsonui-mutate', { ...params, skipRaster: true }),
  inspectSourceNode: (input: {
    readonly projectId: string
    readonly filePath: string
    readonly nodePath: string
  }) => invoke('studio-editor:inspect-source-node', input),
  saveSourceFile: (projectId: string, filePath: string) =>
    invoke('studio-editor:save-source-file', { projectId, filePath }),
  undo: (params: RenderParams) =>
    invoke('studio-editor:history-undo', { ...params, skipRaster: true }),
  redo: (params: RenderParams) =>
    invoke('studio-editor:history-redo', { ...params, skipRaster: true }),
  draftPreview: (params: RenderParams) =>
    invoke('studio-editor:draft-preview', { ...params, skipRaster: true }),
  draftApply: (params: RenderParams) =>
    invoke('studio-editor:draft-apply', { ...params, skipRaster: true, notifyRenderer: true }),
  draftDiscard: (tabId: string) =>
    invoke('studio-editor:draft-discard', { tabId, notifyRenderer: true }),
  mockupList: (tabId: string) => invoke('studio-editor:mockup-list', { tabId }),
  mockupGet: (tabId: string, mockupId: string) =>
    invoke('studio-editor:mockup-get', { tabId, mockupId }),
  mockupDelete: (tabId: string, mockupId: string) =>
    invoke('studio-editor:mockup-delete', { tabId, mockupId }),
  saveSession: (tabId: string) => invoke('studio-editor:session-save', { tabId }),
  reloadSession: (params: RenderParams) =>
    invoke('studio-editor:session-reload', { ...params, skipRaster: true }),
  projectFonts: (projectId: string, names?: readonly string[]) =>
    invoke('studio-editor:project-fonts', names ? { projectId, names } : { projectId }),
  glyphSheets: (projectId: string, pages: readonly string[]) =>
    invoke('studio-editor:glyph-sheets', { projectId, pages }),
  projectTextures: (projectId: string, textures: readonly string[]) =>
    invoke('studio-editor:textures', { projectId, textures }),
  revealFile: (projectId: string, filePath: string) =>
    invoke('studio-editor:reveal-file', { projectId, filePath }),
  openExternal: (projectId: string, filePath: string) =>
    invoke('studio-editor:open-external', { projectId, filePath }),
  confirmCloseWindow: (windowId: string, action: EditorCloseDecision) =>
    invoke('studio-editor:window-close-confirm', { windowId, action }),
  onWindowChanged: (listener: (event: EditorWindowChangedEvent) => void) =>
    subscribe('studio-editor:window-changed', listener),
  onExternalChange: (listener: (event: EditorExternalChangeEvent) => void) =>
    subscribe('studio-editor:external-change', listener),
  onCloseRequested: (listener: (event: EditorCloseRequestedEvent) => void) =>
    subscribe('studio-editor:close-requested', listener),
  onSceneChanged: (listener: (event: EditorSceneChangedEvent) => void) =>
    subscribe('studio-editor:scene-changed', listener),
  onMockupChanged: (listener: (event: EditorMockupChangedEvent) => void) =>
    subscribe('studio-editor:mockup-changed', listener)
}
