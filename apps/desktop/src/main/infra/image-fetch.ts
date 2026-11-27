import { fail, ok, type Result } from '@workbench/shared'
import { safeImageUrl } from './image-url'
import { publicSession } from './public-session'
import { readCapped } from './response-body'

const MAX_BYTES = 10 * 1024 * 1024
const PNG = [0x89, 0x50, 0x4e, 0x47]
const JPEG = [0xff, 0xd8, 0xff]

const startsWith = (bytes: Uint8Array, magic: readonly number[]): boolean =>
  magic.every((b, i) => bytes[i] === b)

const isImage = (bytes: Uint8Array): boolean => startsWith(bytes, PNG) || startsWith(bytes, JPEG)

function fromDataUrl(url: string): Result<Uint8Array> {
  const comma = url.indexOf(',')
  const bytes = new Uint8Array(Buffer.from(url.slice(comma + 1), 'base64'))
  return isImage(bytes) ? ok(bytes) : fail('invalid', '图片格式不支持', { code: 'bad_image' })
}

/**
 * 下载平台 CDN 上的图片（组件图标等）：只接受平台图片域名的 https 地址（演示数据为 data:image），
 * 走不带 Cookie 的公开分区，拒绝重定向，大小与格式（PNG、JPEG）都有限制。
 */
export async function fetchPlatformImage(url: string): Promise<Result<Uint8Array>> {
  const safe = safeImageUrl(url)
  if (!safe) return fail('invalid', '图片地址不可用', { code: 'bad_image_url' })
  if (safe.startsWith('data:')) return fromDataUrl(safe)
  try {
    const response = await publicSession().fetch(safe, {
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(30_000)
    })
    if (!response.ok) {
      return fail('unknown', `图片下载失败（HTTP ${response.status}）`, {
        code: 'image_http',
        params: { status: response.status }
      })
    }
    const bytes = await readCapped(response, MAX_BYTES)
    if (!bytes) return fail('invalid', '图片超过 10 MB', { code: 'image_too_large' })
    return isImage(bytes) ? ok(bytes) : fail('invalid', '图片格式不支持', { code: 'bad_image' })
  } catch {
    return fail('unknown', '图片下载中断，请稍后重试', { code: 'image_download_failed' })
  }
}
