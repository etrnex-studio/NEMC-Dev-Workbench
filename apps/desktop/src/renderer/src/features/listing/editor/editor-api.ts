import type {
  ApplyReviewRequest,
  EditorFileKind,
  EditorSaveRequest,
  PackageCategory
} from '../../../../../shared/dto/editor'
import { NO_CATEGORY } from '../../../../../shared/editor-package'
import { invoke } from '../../../ipc/invoke'

/** 新建与编辑页的 IPC 调用；组件只通过这里访问主进程。 */
export const editorApi = {
  context: () => invoke('editor:context', null),
  item: (id: string) => invoke('editor:item', { id }),
  searchPrerequisites: (keyword: string) => invoke('editor:search-prerequisites', { keyword }),
  searchCollections: (keyword: string) => invoke('editor:search-collections', { keyword }),
  uploadImage: (image: { bytes: Uint8Array; fileName: string; width: number; height: number }) =>
    invoke('editor:upload-image', image),
  uploadFile: (kind: EditorFileKind, category: PackageCategory = NO_CATEGORY) =>
    invoke('editor:upload-file', { kind, ...category }),
  uploadFileData: (
    file: { kind: EditorFileKind; bytes: Uint8Array; fileName: string } & PackageCategory
  ) => invoke('editor:upload-file-data', file),
  uploadVideo: () => invoke('editor:upload-video', null),
  uploadVideoData: (video: { bytes: Uint8Array; fileName: string }) =>
    invoke('editor:upload-video-data', video),
  save: (request: EditorSaveRequest) => invoke('editor:save', request),
  guide: (itemId: string, guideId: string) => invoke('editor:guide', { itemId, guideId }),
  saveGuide: (request: { itemId: string; guideId: string | null; title: string; html: string }) =>
    invoke('editor:guide-save', request),
  removeGuide: (itemId: string, guideId: string) =>
    invoke('editor:guide-remove', { itemId, guideId }),
  applyReview: (request: ApplyReviewRequest) => invoke('editor:apply-review', request),
  agreement: (type: string) => invoke('agreements:get', { type }),
  uploadProjectPackage: (
    request: { projectId: string; componentId: string | null } & PackageCategory
  ) => invoke('editor:upload-project-package', request),
  projectDraft: (projectId: string) => invoke('projects:platform-draft', { id: projectId }),
  bindProject: (projectId: string, componentId: string, planId: string | null) =>
    invoke('projects:bind', { id: projectId, componentId, planId }),
  selfTest: (id: string, confirmQueue: boolean) =>
    invoke('listing:self-test', { id, skipCheck: false, confirmQueue })
}
