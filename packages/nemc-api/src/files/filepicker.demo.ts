import type { DemoRoute } from '../demo/demo-router'
import { raw } from '../demo/demo-router'
import { getFpToken } from '../endpoints/endpoints.gen'

/** 图片以 data URL 回显，让演示中的上传预览可见；其他文件返回一个不可访问的演示地址。 */
async function demoUrl(file: unknown, seq: number): Promise<string> {
  const name = file instanceof File ? file.name : 'file'
  if (file instanceof Blob && /^image\/(png|jpeg)$/.test(file.type)) {
    const bytes = new Uint8Array(await file.arrayBuffer())
    let binary = ''
    // 分段转换，避免一次展开过多参数
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    }
    return `data:${file.type};base64,${btoa(binary)}`
  }
  return `https://demo.invalid/files/${seq}/${encodeURIComponent(name)}`
}

/** 演示上传：不保存文件内容。 */
export function filepickerDemoRoutes(): DemoRoute[] {
  let seq = 0
  const upload = async ({ body }: { body: unknown }) => {
    const file = (body as Record<string, unknown> | undefined)?.['fpfile']
    seq += 1
    const reply = {
      status: 'ok',
      url: await demoUrl(file, seq),
      fsize: file instanceof Blob ? file.size : 0,
      md5: '',
      mime: file instanceof Blob ? file.type : ''
    }
    return raw(reply, undefined, { 'x-ntes-signature': `demo-signature-${seq}` })
  }
  return [
    { method: 'GET', path: getFpToken.path(), handle: () => ({ token: 'demo-token' }) },
    { method: 'POST', path: 'x19/file/new/', handle: upload },
    { method: 'POST', path: 'x19s/file/new/', handle: upload }
  ]
}
