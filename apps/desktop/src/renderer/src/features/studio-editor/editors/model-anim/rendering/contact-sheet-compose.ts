/** Contact Sheet 与动图预览共用离屏场景、姿态求值、相机定位、像素合成与 WebP 编码辅助。 */
import {
  composePoseWithStance,
  evaluateClipPose,
  type AnimationClip,
  type EvaluatedBonePose,
  type ModelFormatProfile,
  type SceneDocument,
  type StanceBasePoseConfig
} from '@workbench/mc-model-anim-engine'
import * as THREE from 'three'
import type { ContactSheetViewAngle } from '../../../../../../../shared/dto/studio-editor'
import type { createDraftGhostOverlay } from '../viewport/draft-ghost-overlay'
import { buildMcReferenceGrids } from '../viewport/mc-grids'
import { resetAndApplyGroupPose, type AssembledSceneGraph } from './nodes'

export const CONTACT_SHEET_VIEW_CFG: Readonly<
  Record<
    ContactSheetViewAngle,
    { readonly label: string; readonly theta: number; readonly phi: number }
  >
> = {
  three_quarter: { label: '3/4', theta: Math.PI * 0.78, phi: Math.PI * 0.36 },
  front: { label: 'Front', theta: Math.PI, phi: Math.PI * 0.5 },
  side: { label: 'Side', theta: Math.PI * 0.5, phi: Math.PI * 0.5 },
  top: { label: 'Top', theta: Math.PI, phi: 0.02 }
}

export function uint8ToBase64(bytes: Uint8Array): string {
  const chunks: string[] = []
  for (let i = 0; i < bytes.byteLength; i += 0x4000) {
    const slice = bytes.subarray(i, Math.min(bytes.byteLength, i + 0x4000))
    chunks.push(String.fromCharCode(...slice))
  }
  return btoa(chunks.join(''))
}

export function applyPoseToGraph(
  graph: AssembledSceneGraph,
  poses: ReadonlyMap<string, EvaluatedBonePose>,
  quatScratch: THREE.Quaternion
): void {
  const lower = new Map<string, EvaluatedBonePose>()
  for (const [k, v] of poses.entries()) lower.set(k.toLowerCase(), v)
  for (const obj of graph.nodeObjects.values()) {
    if (obj instanceof THREE.Group && obj.userData?.nodeKind === 'group') {
      resetAndApplyGroupPose(
        obj,
        poses.get(obj.name) ?? lower.get(obj.name.toLowerCase()),
        quatScratch
      )
    }
  }
  graph.dqsController?.syncPoses()
}

export function evaluateOffscreenPoseMap(opts: {
  readonly doc: SceneDocument
  readonly profile: ModelFormatProfile
  readonly clip: AnimationClip | null
  readonly timeSec: number
  readonly vars?: Readonly<Record<string, number>>
  readonly stanceBasePose?: StanceBasePoseConfig
}): Map<string, EvaluatedBonePose> {
  const poses = opts.clip
    ? evaluateClipPose(opts.clip, opts.timeSec, {
        variables: opts.vars,
        doc: opts.doc,
        profile: opts.profile
      })
    : new Map<string, EvaluatedBonePose>()
  if (opts.stanceBasePose?.enabled) {
    composePoseWithStance(poses, opts.stanceBasePose, {
      doc: opts.doc,
      eulerOrder: opts.profile.eulerOrder
    })
  }
  return poses
}

export function positionCameraForView(
  camera: THREE.PerspectiveCamera,
  box: THREE.Box3,
  opts: { readonly view: ContactSheetViewAngle; readonly aspect: number }
): void {
  const center = new THREE.Vector3()
  const size = new THREE.Vector3()
  box.getCenter(center)
  box.getSize(size)
  const maxDim = Math.max(8, size.x / Math.max(0.5, opts.aspect), size.y, size.z)
  const halfFov = (camera.fov * Math.PI) / 360
  const dist = (maxDim * 0.92) / Math.tan(halfFov)
  const { theta, phi } = CONTACT_SHEET_VIEW_CFG[opts.view]
  const sinPhi = Math.sin(phi)
  camera.aspect = opts.aspect
  camera.position.set(
    center.x + dist * sinPhi * Math.sin(theta),
    center.y + dist * Math.cos(phi),
    center.z + dist * sinPhi * Math.cos(theta)
  )
  camera.lookAt(center)
  camera.updateProjectionMatrix()
}

export function computeFrameBounds(ctx: {
  readonly graph: AssembledSceneGraph
  readonly draftGhost: ReturnType<typeof createDraftGhostOverlay> | null
  readonly rawBox: THREE.Box3
  readonly ghostBox: THREE.Box3
}): THREE.Box3 {
  const { graph, draftGhost, rawBox, ghostBox } = ctx
  graph.root.updateMatrixWorld(true)
  rawBox.setFromObject(graph.root)
  if (draftGhost?.root.visible) {
    draftGhost.root.updateMatrixWorld(true)
    ghostBox.setFromObject(draftGhost.root)
    if (!ghostBox.isEmpty()) rawBox.union(ghostBox)
  }
  if (!rawBox.isEmpty()) return rawBox
  return new THREE.Box3(new THREE.Vector3(-8, 0, -8), new THREE.Vector3(8, 32, 8))
}

export function createIsolatedContactScene(
  showGuides: boolean,
  centeredGrid: boolean
): {
  readonly scene: THREE.Scene
  readonly comMarker: THREE.Mesh | null
  readonly disposeGuides: () => void
} {
  const scene = new THREE.Scene()
  const dir = new THREE.DirectionalLight(0xffffff, 0.55)
  dir.position.set(18, 36, 24)
  scene.add(new THREE.AmbientLight(0xffffff, 0.72), dir)
  if (!showGuides) return { scene, comMarker: null, disposeGuides: () => {} }
  const grids = buildMcReferenceGrids({
    centeredGrid,
    showGrid: true,
    showSubGrid: false,
    showBoundsWarning: false
  })
  scene.add(grids.group)
  const geo = new THREE.RingGeometry(0.6, 1.1, 16)
  geo.rotateX(-Math.PI / 2)
  const mat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
  const comMarker = new THREE.Mesh(geo, mat)
  comMarker.position.set(0, 0.06, 0)
  scene.add(comMarker)
  return {
    scene,
    comMarker,
    disposeGuides: () => (grids.dispose(), geo.dispose(), mat.dispose())
  }
}

const blendCh = (fg: number | undefined, bg: number | undefined, a: number): number =>
  Math.round((fg ?? 0) * a + (bg ?? 29) * (1 - a))

export function compositeCellIntoSheet(ctx: {
  readonly sheet: Uint8Array
  readonly sheetW: number
  readonly cell: Uint8Array
  readonly cellW: number
  readonly cellH: number
  readonly ox: number
  readonly oy: number
}): void {
  for (let y = 0; y < ctx.cellH; y++) {
    const srcStart = y * ctx.cellW * 4
    const dstStart = ((ctx.oy + y) * ctx.sheetW + ctx.ox) * 4
    const borderY = y === 0 || y === ctx.cellH - 1
    for (let x = 0; x < ctx.cellW; x++) {
      const di = dstStart + x * 4
      if (borderY || x === 0 || x === ctx.cellW - 1) {
        ctx.sheet[di] = 58
        ctx.sheet[di + 1] = 63
        ctx.sheet[di + 2] = 71
        ctx.sheet[di + 3] = 255
        continue
      }
      const si = srcStart + x * 4
      const a = (ctx.cell[si + 3] ?? 0) / 255
      ctx.sheet[di] = blendCh(ctx.cell[si], ctx.sheet[di], a)
      ctx.sheet[di + 1] = blendCh(ctx.cell[si + 1], ctx.sheet[di + 1], a)
      ctx.sheet[di + 2] = blendCh(ctx.cell[si + 2], ctx.sheet[di + 2], a)
      ctx.sheet[di + 3] = 255
    }
  }
}

export function compositeOverBackdrop(rgba: Uint8Array): Uint8Array {
  const out = new Uint8Array(rgba.byteLength)
  for (let i = 0; i < rgba.byteLength; i += 4) {
    const a = (rgba[i + 3] ?? 0) / 255
    out[i] = blendCh(rgba[i], 27, a)
    out[i + 1] = blendCh(rgba[i + 1], 29, a)
    out[i + 2] = blendCh(rgba[i + 2], 33, a)
    out[i + 3] = 255
  }
  return out
}

export function annotateSheetLabels(
  sheet: Uint8Array,
  dims: { readonly width: number; readonly height: number },
  cells: readonly { readonly x: number; readonly y: number; readonly label: string }[]
): Uint8Array {
  if (typeof document === 'undefined') return sheet
  const canvas = document.createElement('canvas')
  canvas.width = dims.width
  canvas.height = dims.height
  const ctx2d = canvas.getContext('2d')
  if (!ctx2d) return sheet
  const img = new ImageData(dims.width, dims.height)
  img.data.set(sheet)
  ctx2d.putImageData(img, 0, 0)
  ctx2d.font = '600 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
  ctx2d.textBaseline = 'top'
  for (const c of cells) {
    const padX = 5
    const tw = Math.ceil(ctx2d.measureText(c.label).width) + padX * 2
    ctx2d.fillStyle = 'rgba(27, 29, 33, 0.82)'
    ctx2d.fillRect(c.x + 6, c.y + 6, tw, 18)
    ctx2d.strokeStyle = 'rgba(91, 155, 255, 0.45)'
    ctx2d.strokeRect(c.x + 6.5, c.y + 6.5, tw - 1, 17)
    ctx2d.fillStyle = '#d7dae0'
    ctx2d.fillText(c.label, c.x + 6 + padX, c.y + 9)
  }
  return new Uint8Array(ctx2d.getImageData(0, 0, dims.width, dims.height).data)
}

export function fillSheetBackdrop(sheet: Uint8Array): void {
  for (let i = 0; i < sheet.byteLength; i += 4) {
    sheet[i] = 27
    sheet[i + 1] = 29
    sheet[i + 2] = 33
    sheet[i + 3] = 255
  }
}

function isWebpBytes(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  )
}

async function tryEncodeWebpOffscreen(
  rgba: Uint8Array,
  dims: { readonly width: number; readonly height: number; readonly quality: number }
): Promise<Uint8Array | null> {
  if (typeof OffscreenCanvas === 'undefined' || typeof ImageData === 'undefined') return null
  try {
    const oc = new OffscreenCanvas(dims.width, dims.height)
    const ctx2d = oc.getContext('2d')
    if (!ctx2d || typeof oc.convertToBlob !== 'function') return null
    const img = new ImageData(dims.width, dims.height)
    img.data.set(rgba)
    ctx2d.putImageData(img, 0, 0)
    const blob = await oc.convertToBlob({ type: 'image/webp', quality: dims.quality })
    const bytes = new Uint8Array(await blob.arrayBuffer())
    return isWebpBytes(bytes) ? bytes : null
  } catch {
    return null
  }
}

/** 使用浏览器原生 Canvas/OffscreenCanvas 将 RGBA 编码为静态 WebP；无 DOM 或不支持时返回 null 以便回退 PNG。 */
export async function encodeRgbaToWebpBytes(
  rgba: Uint8Array,
  dims: { readonly width: number; readonly height: number; readonly quality?: number }
): Promise<Uint8Array | null> {
  const quality = dims.quality ?? 0.9
  const offscreen = await tryEncodeWebpOffscreen(rgba, { ...dims, quality })
  if (offscreen) return offscreen
  if (typeof document === 'undefined' || typeof ImageData === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = dims.width
  canvas.height = dims.height
  const ctx2d = canvas.getContext('2d')
  if (!ctx2d || typeof canvas.toBlob !== 'function') return null
  const img = new ImageData(dims.width, dims.height)
  img.data.set(rgba)
  ctx2d.putImageData(img, 0, 0)
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/webp', quality)
  )
  if (!blob) return null
  const bytes = new Uint8Array(await blob.arrayBuffer())
  return isWebpBytes(bytes) ? bytes : null
}
