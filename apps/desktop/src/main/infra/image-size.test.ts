import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  nativeImage: {
    createFromBuffer: vi.fn(() => ({
      isEmpty: () => true,
      getSize: () => ({ width: 0, height: 0 })
    }))
  }
}))

import { nativeImage } from 'electron'
import { imageSize, parseImageHeader } from './image-size'

function makePng(width: number, height: number): Uint8Array {
  const buf = new Uint8Array(32)
  // PNG 签名 + IHDR 块
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0)
  const view = new DataView(buf.buffer)
  view.setUint32(8, 13)
  buf.set([0x49, 0x48, 0x44, 0x52], 12)
  view.setUint32(16, width)
  view.setUint32(20, height)
  return buf
}

function makeJpeg(width: number, height: number, marker = 0xc0): Uint8Array {
  // SOI + APP0 (16 字节含长度) + SOF0/SOF2 + EOI
  const app0 = new Uint8Array(18)
  app0[0] = 0xff
  app0[1] = 0xe0
  new DataView(app0.buffer).setUint16(2, 16)
  const sof = new Uint8Array(13)
  sof[0] = 0xff
  sof[1] = marker
  const view = new DataView(sof.buffer)
  view.setUint16(2, 11)
  sof[4] = 8
  view.setUint16(5, height)
  view.setUint16(7, width)
  return new Uint8Array([0xff, 0xd8, ...app0, ...sof, 0xff, 0xd9])
}

describe('图片尺寸文件头直读', () => {
  it('解析 PNG IHDR 与 JPEG SOF0/SOF2 尺寸，不调用 nativeImage 解码', () => {
    const spy = vi.mocked(nativeImage.createFromBuffer)
    spy.mockClear()
    expect(imageSize(makePng(1920, 1080))).toEqual({ width: 1920, height: 1080 })
    expect(imageSize(makeJpeg(800, 450, 0xc0))).toEqual({ width: 800, height: 450 })
    expect(imageSize(makeJpeg(1280, 720, 0xc2))).toEqual({ width: 1280, height: 720 })
    expect(spy).not.toHaveBeenCalled()
  })

  it('无效或截断的文件头返回 null，未知格式回退到 nativeImage', () => {
    expect(parseImageHeader(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull()
    expect(parseImageHeader(makePng(0, 100))).toBeNull()
    expect(parseImageHeader(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).toBeNull()
    const spy = vi.mocked(nativeImage.createFromBuffer)
    spy.mockClear()
    expect(imageSize(new Uint8Array([0x00, 0x01, 0x02, 0x03]))).toBeNull()
    expect(spy).toHaveBeenCalledTimes(1)
  })
})
