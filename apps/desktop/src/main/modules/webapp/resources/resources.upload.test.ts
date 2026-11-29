import { describe, expect, it } from 'vitest'
import { probeMp4 } from './resources.upload'

function box(type: string, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + payload.length)
  new DataView(out.buffer).setUint32(0, out.length)
  out.set(new TextEncoder().encode(type), 4)
  out.set(payload, 8)
  return out
}

function tkhd(width: number, height: number): Uint8Array {
  const payload = new Uint8Array(84)
  const view = new DataView(payload.buffer)
  view.setUint32(76, width * 65_536)
  view.setUint32(80, height * 65_536)
  return box('tkhd', payload)
}

describe('其他资源：视频上传前的检查', () => {
  it('mp4：跳过宽高为 0 的音轨，识别 H.264', () => {
    const audio = tkhd(0, 0)
    const video = tkhd(1920, 1080)
    const codec = box('avc1', new Uint8Array(4))
    const bytes = new Uint8Array([...audio, ...video, ...codec])
    expect(probeMp4(bytes)).toEqual({ width: 1920, height: 1080, h264: true })
    expect(probeMp4(new Uint8Array([...video]))).toMatchObject({ h264: false })
    expect(probeMp4(new Uint8Array(16))).toBeNull()
  })

  it('按盒头步进跳过 mdat 负荷，不误读 mdat 内的假 tkhd/avc1 字节', () => {
    const ftyp = box('ftyp', new Uint8Array(8))
    // 在 mdat 里塞入伪造的 tkhd 与 avc1 字节，验证盒头步进会整块跳过 mdat
    const decoy = new Uint8Array([...tkhd(640, 480), ...box('avc1', new Uint8Array(4))])
    const mdat = box('mdat', decoy)
    const stsdPayload = new Uint8Array(8 + box('avc3', new Uint8Array(4)).length)
    stsdPayload.set(box('avc3', new Uint8Array(4)), 8)
    const stbl = box('stbl', box('stsd', stsdPayload))
    const mdia = box('mdia', box('minf', stbl))
    const trak = box('trak', new Uint8Array([...tkhd(1280, 720), ...mdia]))
    const moov = box('moov', trak)
    const bytes = new Uint8Array([...ftyp, ...mdat, ...moov])
    expect(probeMp4(bytes)).toEqual({ width: 1280, height: 720, h264: true })
  })
})
