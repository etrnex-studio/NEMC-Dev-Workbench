/**
 * 下载平台组件当前的资源包（从平台组件创建项目）：经官方工作站“下载组件源码”使用的端点
 * （只带当前账号的会话），以流写入文件并限制大小、检查 zip 文件头。
 */
import { createWriteStream } from 'node:fs'
import { open, rm } from 'node:fs/promises'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream as WebReadableStream } from 'node:stream/web'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { WebappDeps } from './webapp.context'

// 与上传上限一致
const MAX_BYTES = 2048 * 1024 ** 2
const TIMEOUT_MS = 30 * 60_000

function limiter(max: number): Transform {
  let total = 0
  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      total += chunk.length
      if (total > max) callback(new Error('limit'))
      else callback(null, chunk)
    }
  })
}

async function isZip(file: string): Promise<boolean> {
  const handle = await open(file, 'r')
  try {
    const head = Buffer.alloc(4)
    await handle.read(head, 0, 4, 0)
    return head.readUInt32LE(0) === 0x04034b50
  } finally {
    await handle.close()
  }
}

async function save(response: Response, dest: string): Promise<Result<null>> {
  if (!response.body) return fail('unknown', '下载没有内容', { code: 'empty_download' })
  try {
    const body = Readable.fromWeb(response.body as unknown as WebReadableStream<Uint8Array>)
    await pipeline(body, limiter(MAX_BYTES), createWriteStream(dest))
  } catch (error) {
    await rm(dest, { force: true })
    if ((error as Error).message === 'limit') {
      return fail('invalid', '资源包超过 2048 MB', {
        code: 'file_too_large',
        params: { limit: '2048 MB' }
      })
    }
    return fail('unknown', '下载中断，请稍后重试', { code: 'download_interrupted' })
  }
  if (await isZip(dest)) return ok(null)
  await rm(dest, { force: true })
  return fail('unknown', '下载的内容不是 zip 资源包', { code: 'not_zip' })
}

/** 响应头 Content-Disposition 中的文件名；没有时为空字符串。 */
function fileNameOf(response: Response): string {
  const header = response.headers.get('content-disposition') ?? ''
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(header)
  if (!match?.[1]) return ''
  try {
    return decodeURIComponent(match[1])
  } catch {
    return match[1]
  }
}

export function createPackageDownloader(deps: Pick<WebappDeps, 'gate' | 'logger'>) {
  return async function download(
    componentId: string,
    dest: string
  ): Promise<Result<{ fileName: string }>> {
    if ((await deps.gate.demo()) === true) {
      return fail('invalid', '演示账号不能下载平台上的资源包，请改为选择本地压缩包', {
        code: 'demo_package'
      })
    }
    const response = await deps.gate.read((client) =>
      client.editor.downloadPackage(componentId, AbortSignal.timeout(TIMEOUT_MS))
    )
    if (!isOk(response)) {
      deps.logger.warn('webapp', `下载资源包失败：${response.message}`)
      return response
    }
    const saved = await save(response.value, dest)
    if (!isOk(saved)) return saved
    return ok({ fileName: fileNameOf(response.value) || `${componentId}.zip` })
  }
}
