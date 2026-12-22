/** 3 段柔弯四肢精确求解、多段脊柱分摊与 lockedBones FBIK 内核硬拦截专项单测。 */
import { describe, expect, it } from 'vitest'
import {
  augmentDocWithDistalTips,
  createEmptyCubeFaces,
  createEmptySceneDocument,
  createFbikRigContext,
  createFbikWorkspace,
  eulerFromQuat,
  inferRigPhysicsMeta,
  quatNormalize,
  solveFullBodyIk,
  type BoneGroupNode,
  type CubeNode,
  type FbikEffector,
  type SceneDocument,
  type SceneNode,
  type Vec3,
  type Vec4
} from '../index'

interface BoneSpec {
  readonly name: string
  readonly parent?: string | null
  readonly origin: Vec3
  readonly withCube?: boolean
}

function makeFlexMultiTorsoDoc(): SceneDocument {
  const specs: readonly BoneSpec[] = [
    { name: 'root', origin: [0, 0, 0], withCube: false },
    { name: 'waist', parent: 'root', origin: [0, 12, 0] },
    { name: 'body', parent: 'waist', origin: [0, 12, 0], withCube: false },
    { name: 'torsoMid', parent: 'body', origin: [0, 16, 0] },
    { name: 'torsoUpper', parent: 'torsoMid', origin: [0, 20, 0] },
    { name: 'head', parent: 'torsoUpper', origin: [0, 24, 0] },
    { name: 'leftArm', parent: 'torsoUpper', origin: [-5, 22, 0] },
    { name: 'leftElbow', parent: 'leftArm', origin: [-5, 17, 0] },
    { name: 'leftForearm', parent: 'leftElbow', origin: [-5, 15, 0] },
    { name: 'leftHand', parent: 'leftForearm', origin: [-5, 10, 0], withCube: false },
    { name: 'rightArm', parent: 'torsoUpper', origin: [5, 22, 0] },
    { name: 'rightElbow', parent: 'rightArm', origin: [5, 17, 0] },
    { name: 'rightForearm', parent: 'rightElbow', origin: [5, 15, 0] },
    { name: 'rightHand', parent: 'rightForearm', origin: [5, 10, 0], withCube: false },
    { name: 'leftLeg', parent: 'root', origin: [-2, 12, 0] },
    { name: 'leftKnee', parent: 'leftLeg', origin: [-2, 7, 0] },
    { name: 'leftShin', parent: 'leftKnee', origin: [-2, 5, 0] },
    { name: 'leftFoot', parent: 'leftShin', origin: [-2, 0, 0], withCube: false },
    { name: 'rightLeg', parent: 'root', origin: [2, 12, 0] },
    { name: 'rightKnee', parent: 'rightLeg', origin: [2, 7, 0] },
    { name: 'rightShin', parent: 'rightKnee', origin: [2, 5, 0] },
    { name: 'rightFoot', parent: 'rightShin', origin: [2, 0, 0], withCube: false }
  ]
  const base = createEmptySceneDocument({ formatId: 'bedrock_entity', name: 'flex_multi_torso' })
  const nodes: Record<string, SceneNode> = {}
  const childrenMap = new Map<string, string[]>()
  for (const s of specs) childrenMap.set(s.name, [])
  for (const s of specs) {
    if (s.parent) childrenMap.get(s.parent)?.push(`bone:${s.name}`)
    if (s.withCube !== false) {
      const cid = `cube:${s.name}`
      childrenMap.get(s.name)?.push(cid)
      const cube: CubeNode = {
        kind: 'cube',
        id: cid,
        name: `${s.name}_cube`,
        parentId: `bone:${s.name}`,
        from: [s.origin[0] - 1, s.origin[1] - 2, s.origin[2] - 1],
        to: [s.origin[0] + 1, s.origin[1] + 2, s.origin[2] + 1],
        origin: s.origin,
        rotation: [0, 0, 0],
        inflate: 0,
        stretch: [1, 1, 1],
        boxUv: true,
        uvOffset: [0, 0],
        mirrorUv: false,
        faces: createEmptyCubeFaces(null, true),
        colorIndex: 0,
        visible: true,
        locked: false,
        export: true
      }
      nodes[cid] = cube
    }
  }
  const rootNodes: string[] = []
  for (const s of specs) {
    const id = `bone:${s.name}`
    const parentId = s.parent ? `bone:${s.parent}` : null
    if (!parentId) rootNodes.push(id)
    const group: BoneGroupNode = {
      kind: 'group',
      id,
      name: s.name,
      parentId,
      origin: s.origin,
      rotation: [0, 0, 0],
      mirrorUv: false,
      reset: false,
      colorIndex: 0,
      visible: true,
      locked: false,
      export: true,
      children: childrenMap.get(s.name) ?? []
    }
    nodes[id] = group
  }
  return { ...base, rootNodes, nodes }
}

const quatAt = (buf: Float64Array, idx: number): Vec4 => [
  buf[idx * 4]!,
  buf[idx * 4 + 1]!,
  buf[idx * 4 + 2]!,
  buf[idx * 4 + 3]!
]

const posAt = (buf: Float64Array, idx: number): Vec3 => [
  buf[idx * 3]!,
  buf[idx * 3 + 1]!,
  buf[idx * 3 + 2]!
]

const dist3 = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

describe('FBIK 3 段柔弯四肢精确求解与多段脊柱/锁定骨拦截', () => {
  it('3 段柔弯手臂与腿部在不同伸展距离下末端世界残差 < 0.05px 且过渡骨 Y/Z 严格为 0', () => {
    const doc = makeFlexMultiTorsoDoc()
    const meta = inferRigPhysicsMeta(doc)
    const fbikDoc = augmentDocWithDistalTips(doc, meta)
    const ctx = createFbikRigContext(fbikDoc, meta)
    const ws = createFbikWorkspace(ctx.hierarchy.boneCount, 4)

    const armTargets: readonly Vec3[] = [
      [-5, 14, -6],
      [-5, 16, -8],
      [-5, 19, -4],
      [-8, 17, -5],
      [-5, 10.2, 0]
    ]
    const leftHandIdx = ctx.indexByName.get('leftHand')!
    const leftElbowIdx = ctx.indexByName.get('leftElbow')!
    const leftForearmIdx = ctx.indexByName.get('leftForearm')!

    for (const target of armTargets) {
      const effs: FbikEffector[] = [
        {
          boneName: 'leftHand',
          targetPos: target,
          solverMode: 'two_bone',
          chainLength: 2,
          poleVector: [0, 0, 1],
          flexSplitBone: 'leftElbow',
          flexSplitWeights: [0.45, 0.55]
        }
      ]
      const res = solveFullBodyIk(ctx, effs, { workspace: ws, maxIterations: 24, tolerance: 1e-4 })
      const err = dist3(posAt(res.worldPos, leftHandIdx), target)
      expect(err).toBeLessThan(0.05)

      const elbowEuler = eulerFromQuat(quatAt(res.localQuats, leftElbowIdx), ctx.eulerOrder)
      const forearmEuler = eulerFromQuat(quatAt(res.localQuats, leftForearmIdx), ctx.eulerOrder)
      expect(Math.abs(elbowEuler[1])).toBeLessThan(1e-6)
      expect(Math.abs(elbowEuler[2])).toBeLessThan(1e-6)
      if (Math.abs(elbowEuler[0] + forearmEuler[0]) > 5) {
        const ratio = elbowEuler[0] / (elbowEuler[0] + forearmEuler[0])
        expect(ratio).toBeCloseTo(0.45, 2)
      }
    }

    const legTargets: readonly Vec3[] = [
      [2, 3, 5],
      [2, 5, 7],
      [2, 2, -3],
      [2, 0.2, 0]
    ]
    const rightFootIdx = ctx.indexByName.get('rightFoot')!
    const rightKneeIdx = ctx.indexByName.get('rightKnee')!
    const rightShinIdx = ctx.indexByName.get('rightShin')!

    for (const target of legTargets) {
      const effs: FbikEffector[] = [
        {
          boneName: 'rightFoot',
          targetPos: target,
          solverMode: 'two_bone',
          chainLength: 2,
          poleVector: [0, 0, -1],
          flexSplitBone: 'rightKnee',
          flexSplitWeights: [0.45, 0.55]
        }
      ]
      const res = solveFullBodyIk(ctx, effs, { workspace: ws, maxIterations: 24, tolerance: 1e-4 })
      const err = dist3(posAt(res.worldPos, rightFootIdx), target)
      expect(err).toBeLessThan(0.05)

      const kneeEuler = eulerFromQuat(quatAt(res.localQuats, rightKneeIdx), ctx.eulerOrder)
      const shinEuler = eulerFromQuat(quatAt(res.localQuats, rightShinIdx), ctx.eulerOrder)
      expect(Math.abs(kneeEuler[1])).toBeLessThan(1e-6)
      expect(Math.abs(kneeEuler[2])).toBeLessThan(1e-6)
      if (Math.abs(kneeEuler[0] + shinEuler[0]) > 5) {
        const ratio = kneeEuler[0] / (kneeEuler[0] + shinEuler[0])
        expect(ratio).toBeCloseTo(0.45, 2)
      }
    }
  })

  it('多段躯干 waist -> torsoMid -> torsoUpper 按 [0.30, 0.35, 0.35] 分摊扭转且空 body 保持零旋转', () => {
    const doc = makeFlexMultiTorsoDoc()
    const meta = inferRigPhysicsMeta(doc)
    const ctx = createFbikRigContext(doc, meta)
    const ws = createFbikWorkspace(ctx.hierarchy.boneCount, 2)

    const res = solveFullBodyIk(ctx, [], {
      workspace: ws,
      maxIterations: 16,
      torsoAim: { deltaEulerDeg: [0, 40, 0], weight: 1 }
    })

    const waistY = eulerFromQuat(
      quatAt(res.localQuats, ctx.indexByName.get('waist')!),
      ctx.eulerOrder
    )[1]
    const midY = eulerFromQuat(
      quatAt(res.localQuats, ctx.indexByName.get('torsoMid')!),
      ctx.eulerOrder
    )[1]
    const upperY = eulerFromQuat(
      quatAt(res.localQuats, ctx.indexByName.get('torsoUpper')!),
      ctx.eulerOrder
    )[1]
    const bodyEuler = eulerFromQuat(
      quatAt(res.localQuats, ctx.indexByName.get('body')!),
      ctx.eulerOrder
    )

    expect(Math.abs(bodyEuler[0]) + Math.abs(bodyEuler[1]) + Math.abs(bodyEuler[2])).toBeLessThan(
      1e-6
    )
    expect(waistY).toBeCloseTo(12, 1)
    expect(midY).toBeCloseTo(14, 1)
    expect(upperY).toBeCloseTo(14, 1)

    // 锁定 waist 后，剩余 40° 在 torsoMid / torsoUpper 间重归一化为各 20°
    const lockedCtx = createFbikRigContext(doc, meta, { lockedBones: ['waist'] })
    const lockedWs = createFbikWorkspace(lockedCtx.hierarchy.boneCount, 2)
    const lockedRes = solveFullBodyIk(lockedCtx, [], {
      workspace: lockedWs,
      maxIterations: 16,
      torsoAim: { deltaEulerDeg: [0, 40, 0], weight: 1 }
    })
    const lockedWaistY = eulerFromQuat(
      quatAt(lockedRes.localQuats, lockedCtx.indexByName.get('waist')!),
      lockedCtx.eulerOrder
    )[1]
    const lockedMidY = eulerFromQuat(
      quatAt(lockedRes.localQuats, lockedCtx.indexByName.get('torsoMid')!),
      lockedCtx.eulerOrder
    )[1]
    const lockedUpperY = eulerFromQuat(
      quatAt(lockedRes.localQuats, lockedCtx.indexByName.get('torsoUpper')!),
      lockedCtx.eulerOrder
    )[1]
    expect(Math.abs(lockedWaistY)).toBeLessThan(1e-6)
    expect(lockedMidY).toBeCloseTo(20, 1)
    expect(lockedUpperY).toBeCloseTo(20, 1)
  })

  it('lockedBones 在 FBIK 内部硬拦截四肢/过渡骨/头部且支持 options.lockedBones=[] 单次解锁', () => {
    const doc = makeFlexMultiTorsoDoc()
    const meta = {
      ...inferRigPhysicsMeta(doc),
      lockedBones: ['leftArm', 'leftElbow', 'head', 'body']
    }
    const ctx = createFbikRigContext(doc, meta)
    const ws = createFbikWorkspace(ctx.hierarchy.boneCount, 2)
    const effs: FbikEffector[] = [
      {
        boneName: 'leftHand',
        targetPos: [-5, 16, -8],
        solverMode: 'two_bone',
        chainLength: 2,
        poleVector: [0, 0, 1],
        flexSplitBone: 'leftElbow',
        flexSplitWeights: [0.45, 0.55]
      }
    ]
    const res = solveFullBodyIk(ctx, effs, {
      workspace: ws,
      maxIterations: 16,
      lookAt: { targetPos: [10, 30, -10], weight: 1 }
    })

    for (const lockedName of ['leftArm', 'leftElbow', 'head', 'body']) {
      const idx = ctx.indexByName.get(lockedName)!
      const q = quatNormalize(quatAt(res.localQuats, idx))
      expect(Math.abs(q[0]) + Math.abs(q[1]) + Math.abs(q[2])).toBeLessThan(1e-6)
    }

    // 传入 lockedBones: [] 临时全解锁后，手臂精确到达目标且头部转向目标
    const unlockedCtx = createFbikRigContext(doc, meta, { lockedBones: [] })
    const unlockedWs = createFbikWorkspace(unlockedCtx.hierarchy.boneCount, 2)
    const unlockedRes = solveFullBodyIk(unlockedCtx, effs, {
      workspace: unlockedWs,
      maxIterations: 24,
      lookAt: { targetPos: [10, 30, -10], weight: 1 }
    })
    expect(
      dist3(posAt(unlockedRes.worldPos, unlockedCtx.indexByName.get('leftHand')!), [-5, 16, -8])
    ).toBeLessThan(0.05)
    const headQ = quatNormalize(
      quatAt(unlockedRes.localQuats, unlockedCtx.indexByName.get('head')!)
    )
    expect(Math.abs(headQ[0]) + Math.abs(headQ[1]) + Math.abs(headQ[2])).toBeGreaterThan(0.05)
  })

  it('外铰链偏移骨架（肘 Z=+2 / 膝 Z=-2，天然带初始折角 + 2px 过渡段）精准求解误差 < 0.05px 且过渡骨纯 X 铰链', () => {
    // 复现 bend.geo.json 外铰链结构：肩/髋与手/脚在 Z=0，肘 pivot 在 Z=+2（初始折角 43.6°），膝 pivot 在 Z=-2
    const baseDoc = makeFlexMultiTorsoDoc()
    const originOverrides: Record<string, readonly [number, number, number]> = {
      'bone:leftElbow': [-5, 17, 2],
      'bone:leftForearm': [-5, 15, 2],
      'bone:rightElbow': [5, 17, 2],
      'bone:rightForearm': [5, 15, 2],
      'bone:leftKnee': [-2, 7, -2],
      'bone:leftShin': [-2, 5, -2],
      'bone:rightKnee': [2, 7, -2],
      'bone:rightShin': [2, 5, -2]
    }
    const nodes: Record<string, SceneNode> = { ...baseDoc.nodes }
    for (const [id, origin] of Object.entries(originOverrides)) {
      const prev = nodes[id] as BoneGroupNode
      nodes[id] = { ...prev, origin }
    }
    const doc: SceneDocument = { ...baseDoc, nodes }

    const meta = inferRigPhysicsMeta(doc)
    const fbikDoc = augmentDocWithDistalTips(doc, meta)
    const ctx = createFbikRigContext(fbikDoc, meta)
    const ws = createFbikWorkspace(ctx.hierarchy.boneCount, 4)

    const leftHandIdx = ctx.indexByName.get('leftHand')!
    const leftElbowIdx = ctx.indexByName.get('leftElbow')!
    const rightFootIdx = ctx.indexByName.get('rightFoot')!
    const rightKneeIdx = ctx.indexByName.get('rightKnee')!

    for (const target of [
      [-5, 14, -6],
      [-5, 16, -7.5],
      [-3, 18, -5],
      [-8, 16, -4],
      [-5, 10.5, -1]
    ] as const) {
      const res = solveFullBodyIk(
        ctx,
        [
          {
            boneName: 'leftHand',
            targetPos: [...target],
            solverMode: 'two_bone',
            chainLength: 2,
            poleVector: [0, 0, 1],
            flexSplitBone: 'leftElbow',
            flexSplitWeights: [0.45, 0.55]
          }
        ],
        { workspace: ws, maxIterations: 24, tolerance: 1e-4 }
      )
      expect(dist3(posAt(res.worldPos, leftHandIdx), [...target])).toBeLessThan(0.05)
      const elbowEuler = eulerFromQuat(quatAt(res.localQuats, leftElbowIdx), ctx.eulerOrder)
      expect(Math.abs(elbowEuler[1])).toBeLessThan(1e-6)
      expect(Math.abs(elbowEuler[2])).toBeLessThan(1e-6)
    }

    for (const target of [
      [2, 3, 5],
      [2, 5, 6],
      [2, 2, -2.5],
      [2, 0.5, 0]
    ] as const) {
      const res = solveFullBodyIk(
        ctx,
        [
          {
            boneName: 'rightFoot',
            targetPos: [...target],
            solverMode: 'two_bone',
            chainLength: 2,
            poleVector: [0, 0, -1],
            flexSplitBone: 'rightKnee',
            flexSplitWeights: [0.45, 0.55]
          }
        ],
        { workspace: ws, maxIterations: 24, tolerance: 1e-4 }
      )
      expect(dist3(posAt(res.worldPos, rightFootIdx), [...target])).toBeLessThan(0.05)
      const kneeEuler = eulerFromQuat(quatAt(res.localQuats, rightKneeIdx), ctx.eulerOrder)
      expect(Math.abs(kneeEuler[1])).toBeLessThan(1e-6)
      expect(Math.abs(kneeEuler[2])).toBeLessThan(1e-6)
    }
  })
})
