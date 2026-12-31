import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'
import type {
  EditorUpload,
  PackageCategory,
  VideoUploadResult
} from '../../../../../../shared/dto/editor'
import { NO_CATEGORY } from '../../../../../../shared/editor-package'
import { richDropFileName } from '../../../../components/domain/rich/use-rich-image-drop'
import { useRequest } from '../../../../composables/use-request'
import { editorApi } from '../editor-api'
import type { MediaState } from '../../../../../../shared/editor'

const toMedia = (upload: EditorUpload): MediaState => ({
  ref: { kind: 'upload', uploadId: upload.uploadId },
  url: upload.previewUrl,
  name: upload.fileName
})

// 与主进程的上限一致：拖入的文件整个经 IPC 传输
const DROP_LIMITS = { image: 10, video: 50, package: 512 } as const

/**
 * 上传：图片裁剪后交给主进程，其余文件经系统对话框选择或拖入框内；正在上传的位置记在 busy 中。
 */
export function useUploads() {
  const { t } = useI18n()
  const message = useMessage()
  const { run } = useRequest()
  const busy = ref<string | null>(null)

  async function track<T>(key: string, call: () => Promise<T>): Promise<T> {
    busy.value = key
    try {
      return await call()
    } finally {
      busy.value = null
    }
  }

  /** 给 ImageField 的上传函数：成功后把引用写入 target。 */
  function cropped(target: MediaState, size: { width: number; height: number }) {
    return async (bytes: Uint8Array, fileName: string) => {
      const { width, height } = size
      const upload = await run(() => editorApi.uploadImage({ bytes, fileName, width, height }))
      if (!upload) return undefined
      Object.assign(target, toMedia(upload))
      return { url: upload.previewUrl, fileName: upload.fileName }
    }
  }

  async function proof(target: MediaState): Promise<void> {
    const upload = await track('proof', () => run(() => editorApi.uploadFile('proof')))
    if (upload) Object.assign(target, toMedia(upload))
  }

  const richImage = () => track('rich', () => run(() => editorApi.uploadFile('rich')))

  const pack = (category: PackageCategory) =>
    track('pack', () => run(() => editorApi.uploadFile('package', category)))

  /** 联机大厅的成就配置包（zip，3MB）。 */
  const achievement = () =>
    track('achievement', () => run(() => editorApi.uploadFile('achievement')))

  async function video(target: MediaState): Promise<void> {
    const result = await track('video', () => run(() => editorApi.uploadVideo()))
    if (result) applyVideo(target, result)
  }

  function applyVideo(target: MediaState, result: VideoUploadResult): void {
    if (result.status === 'rejected') {
      const { problem, width, height } = result
      message.error(t(`editor.video.problems.${problem}`, { width, height }))
      return
    }
    Object.assign(target, toMedia(result.upload))
  }

  const read = createDropReader(t, message)
  const drops = dropUploads({ track, run, read, applyVideo })
  return { busy, cropped, proof, richImage, pack, achievement, video, ...drops }
}

function createDropReader(
  t: ReturnType<typeof useI18n>['t'],
  message: ReturnType<typeof useMessage>
) {
  return async (file: File, limitMb: number, exactLimit = false): Promise<Uint8Array | null> => {
    if (file.size > limitMb * 1024 * 1024) {
      message.error(
        t(exactLimit ? 'imageField.tooLarge' : 'imageField.dropTooLarge', { size: limitMb })
      )
      return null
    }
    try {
      return new Uint8Array(await file.arrayBuffer())
    } catch {
      message.error(t('imageField.readFailed'))
      return null
    }
  }
}

interface DropDeps {
  track: <T>(key: string, call: () => Promise<T>) => Promise<T>
  run: ReturnType<typeof useRequest>['run']
  /** 读出拖入的文件；超过上限或读取失败时提示并返回 null。 */
  read: (file: File, limitMb: number, exactLimit?: boolean) => Promise<Uint8Array | null>
  applyVideo: (target: MediaState, result: VideoUploadResult) => void
}

/** 拖入框内的文件：读出字节后交给主进程，校验与对话框选择相同。 */
function dropUploads({ track, run, read, applyVideo }: DropDeps) {
  const fileData =
    (kind: 'proof' | 'rich' | 'package', file: File, category: PackageCategory = NO_CATEGORY) =>
    async () => {
      const isImage = kind !== 'package'
      const bytes = await read(file, isImage ? DROP_LIMITS.image : DROP_LIMITS.package, isImage)
      if (!bytes) return undefined
      const fileName = kind === 'rich' ? richDropFileName(file) : file.name
      return run(() => editorApi.uploadFileData({ kind, ...category, bytes, fileName }))
    }

  async function proofDrop(target: MediaState, file: File): Promise<void> {
    const upload = await track('proof', fileData('proof', file))
    if (upload) Object.assign(target, toMedia(upload))
  }

  const richImageDrop = (file: File) => track('rich', fileData('rich', file))

  const packDrop = (file: File, category: PackageCategory) =>
    track('pack', fileData('package', file, category))

  async function videoDrop(target: MediaState, file: File): Promise<void> {
    const result = await track('video', async () => {
      const bytes = await read(file, DROP_LIMITS.video)
      return bytes
        ? run(() => editorApi.uploadVideoData({ bytes, fileName: file.name }))
        : undefined
    })
    if (result) applyVideo(target, result)
  }

  return { proofDrop, richImageDrop, packDrop, videoDrop }
}
