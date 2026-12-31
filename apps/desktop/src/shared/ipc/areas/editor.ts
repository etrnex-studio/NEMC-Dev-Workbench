/** 手机版组件的新建与编辑的 IPC 契约与通道白名单。 */
import type {
  ApplyReviewRequest,
  EditorContextView,
  EditorFileKind,
  EditorItemView,
  EditorSaveOutcome,
  EditorSaveRequest,
  EditorUpload,
  PackageCategory,
  ProjectPackageUpload,
  GuideView,
  NamedOption,
  QueueOutcome,
  RichHtml,
  VideoUploadResult
} from '../../dto/editor'

export interface EditorContract {
  'editor:context': { request: null; response: EditorContextView }
  'editor:item': { request: { id: string }; response: EditorItemView }
  'editor:search-prerequisites': {
    request: { keyword: string }
    response: readonly { id: string; name: string }[]
  }
  'editor:search-collections': { request: { keyword: string }; response: readonly NamedOption[] }
  /** 界面裁剪好的固定尺寸图片。 */
  'editor:upload-image': {
    request: { bytes: Uint8Array; fileName: string; width: number; height: number }
    response: EditorUpload
  }
  /** 经系统对话框选择文件后上传；资源包按类别决定格式、通道与宽高限制。 */
  'editor:upload-file': {
    request: { kind: EditorFileKind } & PackageCategory
    response: EditorUpload
  }
  /** 界面拖入的文件：与对话框选择的文件走同样的校验。 */
  'editor:upload-file-data': {
    request: { kind: EditorFileKind; bytes: Uint8Array; fileName: string } & PackageCategory
    response: EditorUpload
  }
  /** 把本地项目打包后作为资源包上传；componentId 为 null 表示新建组件。 */
  'editor:upload-project-package': {
    request: { projectId: string; componentId: string | null } & PackageCategory
    response: ProjectPackageUpload
  }
  'editor:upload-video': { request: null; response: VideoUploadResult }
  /** 界面生成的视频（例如占位视频），与选择的文件走同样的校验。 */
  'editor:upload-video-data': {
    request: { bytes: Uint8Array; fileName: string }
    response: VideoUploadResult
  }
  'editor:save': { request: EditorSaveRequest; response: EditorSaveOutcome }
  'editor:preflight-save': { request: EditorSaveRequest; response: null }
  'editor:guide': { request: { itemId: string; guideId: string }; response: GuideView }
  'editor:guide-save': {
    request: { itemId: string; guideId: string | null; title: string; html: RichHtml }
    response: { guideId: string }
  }
  'editor:guide-remove': { request: { itemId: string; guideId: string }; response: null }
  'editor:apply-review': { request: ApplyReviewRequest; response: QueueOutcome }
}

export const EDITOR_CHANNELS = [
  'editor:context',
  'editor:item',
  'editor:search-prerequisites',
  'editor:search-collections',
  'editor:upload-image',
  'editor:upload-file',
  'editor:upload-file-data',
  'editor:upload-project-package',
  'editor:upload-video',
  'editor:upload-video-data',
  'editor:save',
  'editor:preflight-save',
  'editor:guide',
  'editor:guide-save',
  'editor:guide-remove',
  'editor:apply-review'
] as const satisfies readonly (keyof EditorContract)[]
