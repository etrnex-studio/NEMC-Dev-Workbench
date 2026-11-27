/** filepicker 上传：先在业务 API 取令牌，再以 multipart 发到文件服务（docs/internal/platform/README.md §4）。 */
import { fail, isOk, ok, type Result } from '@workbench/shared'
import { getFpToken } from '../endpoints/endpoints.gen'
import { asRecord, readNumber, readString } from '../mapping/read'
import { UPLOAD_ENDPOINTS } from '../platform'
import type { FetchLike, Transport } from '../transport/transport'

export interface UploadOptions {
  /** 平台的文件类型，例如 csv、image、zip_package。 */
  readonly fileType: string
  /** 安全上传使用 pfp 域名并返回签名。 */
  readonly secure: boolean
  readonly fileName: string
}

export interface UploadedFile {
  readonly url: string
  readonly size: number
  readonly md5: string
  readonly mime: string
  /** 响应头 x-ntes-signature；非安全上传时为空字符串。 */
  readonly signature: string
  /** 上传响应原文（已解析），用于生成上传凭证。 */
  readonly raw: Readonly<Record<string, unknown>>
}

export interface Filepicker {
  upload(file: Blob, options: UploadOptions): Promise<Result<UploadedFile>>
}

const UPLOAD_TIMEOUT_MS = 10 * 60_000

const TITLE = /<title[^>]*>([^<]{1,60})<\/title>/i

/** 返回 HTML 时只取页面标题（例如“403 Forbidden”），便于判断原因；不记录正文。 */
function pageTitle(text: string): string {
  const title = TITLE.exec(text)?.[1]?.trim()
  return title ? `，页面标题“${title}”` : ''
}

/** 失败信息只含阶段、HTTP 状态、内容类型与页面标题，便于从日志判断原因。 */
async function readUpload(response: Response): Promise<Result<UploadedFile>> {
  const text = await response.text()
  const type = response.headers.get('content-type') || '无内容类型'
  const where = `HTTP ${response.status}，${type}${pageTitle(text)}`
  if (response.status >= 400) {
    return fail('rejected', `文件服务拒绝了上传（${where}）`, { code: `HTTP_${response.status}` })
  }
  let body: Record<string, unknown>
  try {
    body = asRecord(JSON.parse(text))
  } catch {
    return fail('unknown', `上传结果无法解析，文件可能已上传（${where}）`, {
      code: 'upload_unparsable'
    })
  }
  const status = readString(body['status'])
  const url = readString(body['url'])
  if ((status && status !== 'ok' && status !== '200') || !url) {
    return fail('rejected', readString(body['msg'], '文件上传失败'), { code: status || 'no_url' })
  }
  return ok({
    url,
    size: readNumber(body['fsize'] ?? body['size']),
    md5: readString(body['md5']),
    mime: readString(body['mime']),
    signature: response.headers.get('x-ntes-signature') ?? '',
    raw: body
  })
}

export function createFilepicker(transport: Transport, fetch: FetchLike): Filepicker {
  return {
    async upload(file, options) {
      const token = await transport.request({
        method: 'GET',
        path: getFpToken.path(),
        query: { file_type: options.fileType, secure: options.secure }
      })
      if (!isOk(token)) return { ...token, message: `获取上传令牌失败：${token.message}` }
      const value = readString(asRecord(token.value)['token'])
      if (!value) return fail('rejected', '平台没有返回上传令牌', { code: 'no_token' })
      const form = new FormData()
      form.append('fpfile', file, options.fileName)
      // 令牌放在表单字段 Authorization 中，不是请求头
      form.append('Authorization', value)
      try {
        const response = await fetch(
          options.secure ? UPLOAD_ENDPOINTS.secure : UPLOAD_ENDPOINTS.plain,
          {
            method: 'POST',
            body: form,
            // 与网页端的 axios 一致；来源头由会话层按 WEBAPP_ORIGIN_URLS 补上
            headers: { Accept: 'application/json, text/plain, */*' },
            credentials: 'omit',
            signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS)
          }
        )
        return await readUpload(response)
      } catch (error) {
        const name = error instanceof Error ? error.name : 'Error'
        return fail('unknown', `上传中断，文件可能已上传（${name}）`, { code: 'upload_aborted' })
      }
    }
  }
}

/** 上传凭证：body 为上传响应 JSON，sign 为响应头签名，fileType 为 filepicker 类型。 */
export interface FileVoucher {
  readonly body: string
  readonly fileType: string
  readonly sign: string
}

/** 凭证在请求体里的写法。 */
export const voucherBody = (v: FileVoucher) => ({
  body: v.body,
  file_type: v.fileType,
  sign: v.sign
})

/**
 * 上传凭证 {body, file_type, sign}：body 按网页端的写法生成（JSON 后把 ": 与 , 换成带空格的形式），
 * 平台很可能用 sign 校验 body，所以要逐字节一致。
 */
export function uploadVoucher(
  file: UploadedFile,
  fileType: 'image' | 'video'
): { body: string; fileType: 'image' | 'video'; sign: string } {
  const body = JSON.stringify(file.raw).replace(/":/g, '": ').replace(/,/g, ', ')
  return { body, fileType, sign: file.signature }
}
