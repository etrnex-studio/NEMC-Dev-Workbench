/**
 * 占位素材：白底黑字，标题为模组名，副标题提示发布前更换。图片按槽位尺寸生成 PNG；
 * 视频为 1280×720 的 H.264 mp4，默认 20 秒、底部进度条随时间走动，能编码 AAC 时附静音音轨。
 */
import { PLACEHOLDER_COLORS } from '../../theme/tokens'

export interface PlaceholderText {
  readonly title: string
  readonly subtitle: string
}

interface Size {
  readonly width: number
  readonly height: number
}

const FONT = "'Microsoft YaHei UI', 'PingFang SC', 'Segoe UI', sans-serif"
const VIDEO: Size = { width: 1280, height: 720 }
const FPS = 30
/** 占位视频的时长：太短的视频可能通不过平台的文件校验。 */
const PLACEHOLDER_VIDEO_SECONDS = 20
const SAMPLE_RATE = 48_000
const AUDIO = { numberOfChannels: 2, sampleRate: SAMPLE_RATE, bitrate: 128_000 } as const

/** 从 start 开始逐步缩小，直到 measure(size) 不超过 maxWidth；不小于 min。 */
export function fitFontSize(
  measure: (size: number) => number,
  limits: { readonly start: number; readonly min: number; readonly maxWidth: number }
): number {
  let size = Math.max(limits.min, Math.floor(limits.start))
  while (size > limits.min && measure(size) > limits.maxWidth) size -= 1
  return size
}

type Context2D = OffscreenCanvasRenderingContext2D

function draw(ctx: Context2D, { width, height }: Size, text: PlaceholderText): void {
  const c = PLACEHOLDER_COLORS
  ctx.fillStyle = c.background
  ctx.fillRect(0, 0, width, height)
  const line = Math.max(2, Math.round(Math.min(width, height) * 0.012))
  ctx.strokeStyle = c.frame
  ctx.lineWidth = line
  ctx.strokeRect(line * 2, line * 2, width - line * 4, height - line * 4)

  const maxWidth = width * 0.84
  const titleFont = (size: number) => `600 ${size}px ${FONT}`
  const title = fitFontSize(
    (size) => {
      ctx.font = titleFont(size)
      return ctx.measureText(text.title).width
    },
    { start: Math.min(height * 0.2, width * 0.12), min: 10, maxWidth }
  )
  const sub = Math.max(10, Math.round(title * 0.42))
  const gap = Math.round(sub * 0.9)
  const top = (height - (title + gap + sub)) / 2

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = titleFont(title)
  ctx.fillStyle = c.title
  ctx.fillText(text.title, width / 2, top + title / 2, maxWidth)
  ctx.font = `${sub}px ${FONT}`
  ctx.fillStyle = c.subtitle
  ctx.fillText(text.subtitle, width / 2, top + title + gap + sub / 2, maxWidth)
}

function canvasOf(size: Size, text: PlaceholderText): OffscreenCanvas {
  const canvas = new OffscreenCanvas(size.width, size.height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas 2d context unavailable')
  draw(ctx, size, text)
  return canvas
}

/** 按槽位的精确尺寸生成 PNG。 */
export async function placeholderImage(size: Size, text: PlaceholderText): Promise<Uint8Array> {
  const blob = await canvasOf(size, text).convertToBlob({ type: 'image/png' })
  return new Uint8Array(await blob.arrayBuffer())
}

const clock = (s: number) => `00:${String(Math.floor(s)).padStart(2, '0')}`

/** 每一帧在底部画进度条与计时，让画面随时间变化。 */
function drawProgress(
  ctx: Context2D,
  base: OffscreenCanvas,
  { t, seconds }: { t: number; seconds: number }
): void {
  const { width, height } = VIDEO
  const c = PLACEHOLDER_COLORS
  ctx.drawImage(base, 0, 0)
  const barY = height - 56
  ctx.fillStyle = c.frame
  ctx.fillRect(80, barY, width - 160, 6)
  ctx.fillStyle = c.subtitle
  ctx.fillRect(80, barY, ((width - 160) * t) / seconds, 6)
  ctx.font = `20px ${FONT}`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'bottom'
  ctx.fillText(`${clock(t)} / ${clock(seconds)}`, width - 80, barY - 10)
}

/** 生成占位 mp4：每秒一个关键帧；系统能编码 AAC 时附静音音轨。 */
export async function placeholderVideo(
  text: PlaceholderText,
  seconds = PLACEHOLDER_VIDEO_SECONDS
): Promise<Uint8Array> {
  const { AudioBufferSource, BufferTarget, CanvasSource, canEncodeAudio, Mp4OutputFormat, Output } =
    await import('mediabunny')
  const base = canvasOf(VIDEO, text)
  const canvas = new OffscreenCanvas(VIDEO.width, VIDEO.height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas 2d context unavailable')
  const target = new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target })
  const video = new CanvasSource(canvas, { codec: 'avc', bitrate: 800_000, keyFrameInterval: 1 })
  output.addVideoTrack(video, { frameRate: FPS })
  const audio = (await canEncodeAudio('aac', AUDIO))
    ? new AudioBufferSource({ codec: 'aac', bitrate: AUDIO.bitrate })
    : null
  if (audio) output.addAudioTrack(audio)
  await output.start()
  for (let frame = 0; frame < seconds * FPS; frame++) {
    drawProgress(ctx, base, { t: frame / FPS, seconds })
    await video.add(frame / FPS, 1 / FPS)
    // 每半秒让出一次主线程，避免持续编码期间界面动画与取消交互卡顿
    if (frame > 0 && frame % 15 === 0) await new Promise<void>((r) => setTimeout(r, 0))
  }
  if (audio) {
    const { numberOfChannels, sampleRate } = AUDIO
    await audio.add(new AudioBuffer({ length: sampleRate * seconds, sampleRate, numberOfChannels }))
  }
  await output.finalize()
  if (!target.buffer) throw new Error('mp4 output is empty')
  return new Uint8Array(target.buffer)
}
