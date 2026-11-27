/** 固定比例裁剪的几何计算：图片始终铺满裁剪框，可拖动、缩放、按 90° 旋转。 */
export interface Size {
  readonly width: number
  readonly height: number
}

export interface CropState {
  /** 顺时针旋转角度，取 0 / 90 / 180 / 270。 */
  readonly rotation: number
  /** 相对原图像素的缩放倍数。 */
  readonly scale: number
  /** 图片中心相对裁剪框中心的偏移（裁剪框像素）。 */
  readonly x: number
  readonly y: number
}

/** 最多放大到刚好铺满时的 5 倍。 */
export const MAX_ZOOM = 5

const rotatedSize = (image: Size, rotation: number): Size =>
  rotation % 180 === 0 ? image : { width: image.height, height: image.width }

/** 刚好铺满裁剪框的最小缩放。 */
export function coverScale(image: Size, frame: Size, rotation: number): number {
  const r = rotatedSize(image, rotation)
  return Math.max(frame.width / r.width, frame.height / r.height)
}

/** 把缩放与偏移限制在“图片始终铺满裁剪框”的范围内。 */
export function clampCrop(state: CropState, image: Size, frame: Size): CropState {
  const min = coverScale(image, frame, state.rotation)
  const scale = Math.min(Math.max(state.scale, min), min * MAX_ZOOM)
  const r = rotatedSize(image, state.rotation)
  const limitX = Math.max(0, (r.width * scale - frame.width) / 2)
  const limitY = Math.max(0, (r.height * scale - frame.height) / 2)
  const clamp = (v: number, limit: number) => Math.min(Math.max(v, -limit), limit)
  return { rotation: state.rotation, scale, x: clamp(state.x, limitX), y: clamp(state.y, limitY) }
}

export function initialCrop(image: Size, frame: Size): CropState {
  return { rotation: 0, scale: coverScale(image, frame, 0), x: 0, y: 0 }
}

/** 原图与裁剪框尺寸。 */
export interface CropFrame {
  readonly image: Size
  readonly frame: Size
}

export function rotate(state: CropState, { image, frame }: CropFrame, step: 1 | -1): CropState {
  const rotation = (state.rotation + step * 90 + 360) % 360
  return clampCrop(
    { rotation, scale: coverScale(image, frame, rotation), x: 0, y: 0 },
    image,
    frame
  )
}

/** 以裁剪框内某点为中心缩放，鼠标下的像素保持不动。 */
export function zoomAt(
  state: CropState,
  { image, frame }: CropFrame,
  zoom: { factor: number; x: number; y: number }
): CropState {
  const next = clampCrop({ ...state, scale: state.scale * zoom.factor }, image, frame)
  const k = next.scale / state.scale
  const moved = { ...next, x: zoom.x - (zoom.x - state.x) * k, y: zoom.y - (zoom.y - state.y) * k }
  return clampCrop(moved, image, frame)
}

/** 在输出画布上绘制裁剪结果所需的变换参数（输出像素）。 */
export function outputTransform(state: CropState, frame: Size, output: Size) {
  const k = output.width / frame.width
  return {
    translateX: output.width / 2 + state.x * k,
    translateY: output.height / 2 + state.y * k,
    radians: (state.rotation * Math.PI) / 180,
    scale: state.scale * k
  }
}
