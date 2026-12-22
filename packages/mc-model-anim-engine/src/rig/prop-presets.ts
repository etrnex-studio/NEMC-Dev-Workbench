/** 内置武器预设、简易参考盒几何/纹理构建器与挂件刀尖世界坐标计算。 */
import type {
  BoneGroupNode,
  BuiltinPropPreset,
  CubeFaceDir,
  CubeFaceUv,
  CubeNode,
  LocatorNode,
  Mat4Tuple,
  PrimitiveBoxPropSpec,
  SceneDocument,
  SceneNode,
  SceneNodeId,
  TextureResource,
  Vec3,
  Vec4
} from '../ir'
import { CUBE_FACE_DIRS } from '../ir'
import { mat4FromTranslationRotationScale, mat4Multiply, mat4TransformPoint } from '../math'

export const BUILTIN_PROP_PRESETS: readonly BuiltinPropPreset[] = [
  'mc_sword',
  'mc_chokuto',
  'mc_axe',
  'mc_spear',
  'mc_shield'
] as const

export const PROP_TIP_LOCATOR_NAME = 'prop_tip'
const PROP_TEX_SIZE = 16

type SwatchId = 'edge' | 'spine' | 'metal' | 'tip' | 'gold' | 'wood' | 'plank' | 'box'

const SWATCH_UV: Readonly<Record<SwatchId, Vec4>> = {
  edge: [0, 0, 4, 4],
  spine: [4, 0, 8, 4],
  metal: [8, 0, 12, 4],
  tip: [12, 0, 16, 4],
  gold: [0, 4, 4, 8],
  wood: [4, 4, 8, 8],
  plank: [8, 4, 12, 8],
  box: [12, 4, 16, 8]
}

const SWATCH_RGBA: Readonly<Record<SwatchId, readonly [number, number, number, number]>> = {
  edge: [208, 240, 255, 255],
  spine: [46, 54, 68, 255],
  metal: [132, 150, 174, 255],
  tip: [255, 92, 48, 255],
  gold: [236, 188, 68, 255],
  wood: [112, 74, 44, 255],
  plank: [168, 124, 76, 255],
  box: [96, 176, 244, 255]
}

export interface BuiltPropAsset {
  readonly id: string
  readonly name: string
  readonly defaultTargetBone: string
  readonly doc: SceneDocument
  readonly tipLocalPos: Vec3
  readonly texture: {
    readonly id: string
    readonly width: number
    readonly height: number
    readonly rgba: Uint8Array
  }
}

type CubeTuple = readonly [
  id: string,
  from: Vec3,
  to: Vec3,
  def: SwatchId,
  north?: SwatchId,
  south?: SwatchId,
  up?: SwatchId,
  down?: SwatchId
]

interface PresetBlueprint {
  readonly name: string
  readonly defaultTargetBone: string
  readonly tipLocalPos: Vec3
  readonly cubes: readonly CubeTuple[]
}

const PRESET_BLUEPRINTS: Readonly<Record<BuiltinPropPreset, PresetBlueprint>> = {
  // 武器预设遵循 Bedrock rightItem 惯例：长度轴沿 -Z（刀尖在 -Z）、刃面位于 Y-Z 平面，使 scale.z 直接呈现纵向 Smear 拉伸
  mc_sword: {
    name: 'MC Sword',
    defaultTargetBone: 'rightItem',
    tipLocalPos: [0, 0, -18.4],
    cubes: [
      ['grip', [-0.8, -0.8, -1], [0.8, 0.8, 3], 'wood'],
      ['guard', [-1, -3, -2.4], [1, 3, -1], 'gold'],
      ['blade', [-0.5, -1.2, -18], [0.5, 1.2, -2.4], 'metal', 'edge', 'spine', 'spine', 'edge']
    ]
  },
  mc_chokuto: {
    name: 'MC Chokuto',
    defaultTargetBone: 'rightItem',
    tipLocalPos: [0, -0.2, -22.4],
    cubes: [
      ['grip', [-0.7, -0.7, -1], [0.7, 0.7, 4], 'wood'],
      ['tsuba', [-1.8, -1.8, -1.8], [1.8, 1.8, -1], 'gold'],
      ['blade', [-0.45, -1.1, -22], [0.45, 0.8, -1.8], 'metal', 'edge', 'spine', 'spine', 'edge']
    ]
  },
  mc_axe: {
    name: 'MC Axe',
    defaultTargetBone: 'rightItem',
    tipLocalPos: [0, -4.4, -16.4],
    cubes: [
      ['haft', [-0.8, -0.8, -16], [0.8, 0.8, 4], 'wood'],
      ['head', [-0.85, -4.4, -16.4], [0.85, 1.2, -10], 'metal', 'edge', 'spine', 'spine', 'edge']
    ]
  },
  mc_spear: {
    name: 'MC Spear',
    defaultTargetBone: 'rightItem',
    tipLocalPos: [0, 0, -30.4],
    cubes: [
      ['shaft', [-0.65, -0.65, -22], [0.65, 0.65, 8], 'wood'],
      ['collar', [-1.1, -1.1, -23], [1.1, 1.1, -21.5], 'gold'],
      ['head', [-0.45, -1.3, -30], [0.45, 1.3, -23], 'metal', 'edge', 'spine', 'edge', 'edge']
    ]
  },
  mc_shield: {
    name: 'MC Shield',
    defaultTargetBone: 'leftItem',
    tipLocalPos: [0, 7.2, -1.1],
    cubes: [
      ['handle', [-1, -2, 0.8], [1, 2, 3.2], 'wood'],
      ['board', [-5, -7, -1], [5, 7, 0.8], 'plank', 'edge', 'spine'],
      ['rim', [-5.3, 5.8, -1.2], [5.3, 7.2, 1], 'gold']
    ]
  }
}

/** 生成 16x16 高对比度程序化调色板 RGBA 纹理（刃面亮银蓝、刀背深钢灰、尖端亮橙红）。 */
export function buildPropPaletteRgba(): Uint8Array {
  const rgba = new Uint8Array(PROP_TEX_SIZE * PROP_TEX_SIZE * 4)
  for (const [id, rect] of Object.entries(SWATCH_UV) as [SwatchId, Vec4][]) {
    const col = SWATCH_RGBA[id]
    for (let y = rect[1]; y < rect[3]; y++) {
      for (let x = rect[0]; x < rect[2]; x++) {
        const shade = ((x + y) & 1) === 0 ? 0 : -6
        const idx = (y * PROP_TEX_SIZE + x) * 4
        rgba[idx] = Math.max(0, Math.min(255, col[0] + shade))
        rgba[idx + 1] = Math.max(0, Math.min(255, col[1] + shade))
        rgba[idx + 2] = Math.max(0, Math.min(255, col[2] + shade))
        rgba[idx + 3] = col[3]
      }
    }
  }
  return rgba
}

function makeCubeFaces(
  spec: CubeTuple,
  textureId: string
): Readonly<Record<CubeFaceDir, CubeFaceUv>> {
  const override: Partial<Record<CubeFaceDir, SwatchId>> = {
    north: spec[4],
    south: spec[5],
    up: spec[6],
    down: spec[7]
  }
  const out = {} as Record<CubeFaceDir, CubeFaceUv>
  for (const dir of CUBE_FACE_DIRS) {
    out[dir] = { uv: SWATCH_UV[override[dir] ?? spec[3]], rotation: 0, textureId, enabled: true }
  }
  return out
}

function makePropCube(spec: CubeTuple, parentId: SceneNodeId, textureId: string): CubeNode {
  return {
    kind: 'cube',
    id: `cube:${spec[0]}`,
    name: spec[0],
    parentId,
    from: spec[1],
    to: spec[2],
    origin: [0, 0, 0],
    rotation: [0, 0, 0],
    inflate: 0,
    stretch: [1, 1, 1],
    boxUv: false,
    uvOffset: [0, 0],
    mirrorUv: false,
    faces: makeCubeFaces(spec, textureId),
    colorIndex: 0,
    visible: true,
    locked: false,
    export: true
  }
}

function buildPropNodes(opts: {
  readonly rootId: string
  readonly texId: string
  readonly tipLocalPos: Vec3
  readonly cubes: readonly CubeTuple[]
  readonly showTipMarker: boolean
}): Record<SceneNodeId, SceneNode> {
  const nodes: Record<SceneNodeId, SceneNode> = {}
  const childIds: SceneNodeId[] = []
  for (const c of opts.cubes) {
    const node = makePropCube(c, opts.rootId, opts.texId)
    nodes[node.id] = node
    childIds.push(node.id)
  }
  if (opts.showTipMarker) {
    const [tx, ty, tz] = opts.tipLocalPos
    const r = 0.45
    const marker = makePropCube(
      ['tipMarker', [tx - r, ty - r, tz - r], [tx + r, ty + r, tz + r], 'tip'],
      opts.rootId,
      opts.texId
    )
    nodes[marker.id] = marker
    childIds.push(marker.id)
  }
  const locator: LocatorNode = {
    kind: 'locator',
    id: 'locator:prop_tip',
    name: PROP_TIP_LOCATOR_NAME,
    parentId: opts.rootId,
    position: opts.tipLocalPos,
    rotation: [0, 0, 0],
    ignoreInheritedScale: false,
    visible: true,
    locked: false,
    export: true
  }
  nodes[locator.id] = locator
  childIds.push(locator.id)
  const rootGroup: BoneGroupNode = {
    kind: 'group',
    id: opts.rootId,
    name: 'prop_root',
    parentId: null,
    origin: [0, 0, 0],
    rotation: [0, 0, 0],
    mirrorUv: false,
    reset: false,
    colorIndex: 0,
    visible: true,
    locked: false,
    export: true,
    children: childIds
  }
  nodes[opts.rootId] = rootGroup
  return nodes
}

function assemblePropDocument(opts: {
  readonly id: string
  readonly name: string
  readonly defaultTargetBone: string
  readonly tipLocalPos: Vec3
  readonly cubes: readonly CubeTuple[]
  readonly showTipMarker: boolean
}): BuiltPropAsset {
  const texId = `builtin_prop_tex:${opts.id}`
  const rootId = 'bone:prop_root'
  const textureResource: TextureResource = {
    id: texId,
    name: `${opts.id}.png`,
    path: texId,
    relativePath: texId,
    width: PROP_TEX_SIZE,
    height: PROP_TEX_SIZE,
    uvWidth: PROP_TEX_SIZE,
    uvHeight: PROP_TEX_SIZE,
    wrapMode: 'clamp',
    renderSides: 'front',
    frameCount: 1,
    frameTime: 1
  }
  const doc: SceneDocument = {
    id: `procedural_prop_${opts.id}`,
    formatId: 'bedrock_entity',
    name: opts.name,
    modelIdentifier: `geometry.workbench.${opts.id}`,
    textureWidth: PROP_TEX_SIZE,
    textureHeight: PROP_TEX_SIZE,
    visibleBox: [2, 2.5, 2],
    visibleBoxOffset: [0, 1, 0],
    ambientOcclusion: true,
    frontGuiLight: false,
    rootNodes: [rootId],
    nodes: buildPropNodes({ rootId, texId, ...opts }),
    textures: [textureResource],
    displaySlots: {},
    animations: [],
    controllers: []
  }
  return {
    id: opts.id,
    name: opts.name,
    defaultTargetBone: opts.defaultTargetBone,
    doc,
    tipLocalPos: opts.tipLocalPos,
    texture: {
      id: texId,
      width: PROP_TEX_SIZE,
      height: PROP_TEX_SIZE,
      rgba: buildPropPaletteRgba()
    }
  }
}

/** 构建 5 种内置 MC 武器/盾牌预设场景文档与程序化高对比纹理。 */
export function buildBuiltinPropPresetDocument(preset: BuiltinPropPreset): BuiltPropAsset {
  const bp = PRESET_BLUEPRINTS[preset]
  return assemblePropDocument({ id: preset, ...bp, showTipMarker: true })
}

const clampBoxAxis = (n: number): number =>
  Number.isFinite(n) ? Math.max(0.05, Math.min(256, n)) : 2

/** 构建简易参考盒场景文档（支持自定义尺寸、枢轴偏移与尖端标记）。 */
export function buildPrimitiveBoxPropDocument(spec: PrimitiveBoxPropSpec): BuiltPropAsset {
  const [sx, sy, sz] = [
    clampBoxAxis(spec.size[0]),
    clampBoxAxis(spec.size[1]),
    clampBoxAxis(spec.size[2])
  ]
  const [px, py, pz] = spec.pivotOffset ?? [0, 0, 0]
  return assemblePropDocument({
    id: `primitive_box_${sx}x${sy}x${sz}`,
    name: `Box ${sx}x${sy}x${sz}`,
    defaultTargetBone: 'rightItem',
    tipLocalPos: [px, py + sy, pz],
    cubes: [
      [
        'primitiveBox',
        [px - sx * 0.5, py, pz - sz * 0.5],
        [px + sx * 0.5, py + sy, pz + sz * 0.5],
        'box',
        'edge',
        'spine',
        'edge'
      ]
    ],
    showTipMarker: spec.tipMarker !== false
  })
}

/** 从挂件文档解析局部尖端位置：优先读取 prop_tip 定位点，否则回退为距原点最远的包围盒顶点。 */
export function resolvePropTipLocalPos(doc: SceneDocument): Vec3 {
  for (const node of Object.values(doc.nodes)) {
    if (node.kind === 'locator' && node.name.toLowerCase() === PROP_TIP_LOCATOR_NAME) {
      return node.position
    }
  }
  let best: Vec3 = [0, 0, 0]
  let bestDistSq = -1
  for (const node of Object.values(doc.nodes)) {
    if (node.kind !== 'cube') continue
    const pts: readonly Vec3[] = [
      node.from,
      node.to,
      [(node.from[0] + node.to[0]) * 0.5, node.to[1], (node.from[2] + node.to[2]) * 0.5]
    ]
    for (const pt of pts) {
      const d2 = pt[0] * pt[0] + pt[1] * pt[1] + pt[2] * pt[2]
      if (d2 > bestDistSq) {
        bestDistSq = d2
        best = pt
      }
    }
  }
  return best
}

/** 计算挂件尖端在世界空间中的精确坐标：M_bone * T(offset) * R_ZYX(rotationDeg) * S(scale) * tipLocal。 */
export function computeAttachmentTipWorldPos(opts: {
  readonly boneWorldMat: Mat4Tuple
  readonly offset: Vec3
  readonly rotationDeg: Vec3
  readonly scale: Vec3
  readonly tipLocal: Vec3
}): Vec3 {
  const localMat = mat4FromTranslationRotationScale(opts.offset, opts.rotationDeg, {
    scale: opts.scale,
    order: 'ZYX'
  })
  return mat4TransformPoint(mat4Multiply(opts.boneWorldMat, localMat), opts.tipLocal)
}
