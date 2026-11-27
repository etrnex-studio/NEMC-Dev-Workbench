/** 只读文件头的媒体信息：PNG 的宽高（IHDR），Ogg Vorbis 的标称码率（标识头）。 */

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** 需要读取的文件头长度。 */
export const PNG_HEAD = 24
export const OGG_HEAD = 512

const view = (bytes: Uint8Array): DataView =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

export function pngSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < PNG_HEAD || PNG_SIGNATURE.some((b, i) => bytes[i] !== b)) return null
  const ihdr = String.fromCharCode(...bytes.subarray(12, 16))
  if (ihdr !== 'IHDR') return null
  return { width: view(bytes).getUint32(16), height: view(bytes).getUint32(20) }
}

/** 第一页的第一个包是 Vorbis 标识头时取其中的标称码率（bit/s）；不是 Vorbis 或没有标称码率时为 null。 */
export function oggNominalBitrate(bytes: Uint8Array): number | null {
  if (bytes.length < 28 || String.fromCharCode(...bytes.subarray(0, 4)) !== 'OggS') return null
  const start = 27 + (bytes[26] ?? 0)
  if (bytes.length < start + 28) return null
  const packet = bytes.subarray(start)
  if (packet[0] !== 1 || String.fromCharCode(...packet.subarray(1, 7)) !== 'vorbis') return null
  const nominal = view(packet).getInt32(20, true)
  return nominal > 0 ? nominal : null
}
