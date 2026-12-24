import { describe, expect, it } from 'vitest'
import { readRichImageFile, richDropFileName } from './use-rich-image-drop'

describe('richDropFileName & readRichImageFile', () => {
  it('保留去空白后的文件名，无文件名时按 MIME 兜底', () => {
    expect(richDropFileName(new File(['a'], '  shot.png  ', { type: 'image/png' }))).toBe(
      'shot.png'
    )
    expect(richDropFileName(new File(['a'], '', { type: 'image/png' }))).toBe('pasted.png')
    expect(richDropFileName(new File(['a'], '   ', { type: 'image/jpeg' }))).toBe('pasted.jpg')
  })

  it('读取合法图片字节并在超限或读取失败时返回对应状态', async () => {
    const small = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'ok.png', {
      type: 'image/png'
    })
    const res = await readRichImageFile(small, 1)
    expect(typeof res).toBe('object')
    if (typeof res === 'object') {
      expect(res.fileName).toBe('ok.png')
      expect([...res.bytes]).toEqual([0x89, 0x50, 0x4e, 0x47])
    }

    const huge = new File([new Uint8Array(2 * 1024 * 1024)], 'huge.png', { type: 'image/png' })
    expect(await readRichImageFile(huge, 1)).toBe('too_large')

    const broken = new File(['x'], 'broken.png', { type: 'image/png' })
    broken.arrayBuffer = () => Promise.reject(new Error('not readable'))
    expect(await readRichImageFile(broken, 1)).toBe('unreadable')
  })
})
