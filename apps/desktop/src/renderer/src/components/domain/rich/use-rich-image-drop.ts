/** 富文本拖入或粘贴图片文件的大小校验与字节读取；上传动作由各业务域传入。 */
import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'

const RICH_IMAGE_LIMIT_MB = 10

export function richDropFileName(file: File): string {
  const name = file.name.trim()
  if (name) return name
  return file.type === 'image/jpeg' ? 'pasted.jpg' : 'pasted.png'
}

export async function readRichImageFile(
  file: File,
  limitMb = RICH_IMAGE_LIMIT_MB
): Promise<{ readonly bytes: Uint8Array; readonly fileName: string } | 'too_large' | 'unreadable'> {
  if (file.size > limitMb * 1024 * 1024) return 'too_large'
  try {
    return { bytes: new Uint8Array(await file.arrayBuffer()), fileName: richDropFileName(file) }
  } catch {
    return 'unreadable'
  }
}

export function useRichImageDrop(
  upload: (input: { bytes: Uint8Array; fileName: string }) => Promise<string | undefined>
) {
  const { t } = useI18n()
  const message = useMessage()
  return async (file: File): Promise<string | undefined> => {
    const read = await readRichImageFile(file, RICH_IMAGE_LIMIT_MB)
    if (read === 'too_large') {
      message.error(t('imageField.tooLarge', { size: RICH_IMAGE_LIMIT_MB }))
      return undefined
    }
    if (read === 'unreadable') {
      message.error(t('imageField.readFailed'))
      return undefined
    }
    return upload(read)
  }
}
