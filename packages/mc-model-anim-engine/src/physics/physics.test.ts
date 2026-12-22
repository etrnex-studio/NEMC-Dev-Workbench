import { describe, expect, it } from 'vitest'
import {
  bakeBoneTransformSpaceRange,
  bakeSecondaryChainToClip,
  composePoseWithStance,
  convertWorldSamplesToLocalDelta,
  createEmptyCubeFaces,
  createEmptySceneDocument,
  DEFAULT_EARTH_GRAVITY_PX_S2,
  DEFAULT_MC_GRAVITY_PX_S2,
  DEFAULT_PX_PER_METER,
  evaluateClipPose,
  inferRigPhysicsMeta,
  mat4TransformPoint,
  quatFromEuler,
  quatMultiply,
  quatNormalize,
  simulateSecondarySpringChain,
  solveParabolicArcFromApex,
  solveParabolicArcFromTarget,
  solveSceneForwardKinematics,
  switchBoneTransformSpace,
  validateRigPhysicsMeta,
  validateRigSidecarDocument,
  type AnimationClip,
  type BoneGroupNode,
  type ClipAudioBinding,
  type CubeNode,
  type RigPhysicsColliderConfig,
  type RigSecondarySpringChain,
  type RigSidecarDocument,
  type SceneDocument,
  type SceneNode,
  type StanceBasePoseConfig,
  type Vec3,
  type Vec4
} from '../index'
import { bakeIkFollowToClip, collectSpringChainBoneNames } from './index'

function makeHierarchyDoc(): SceneDocument {
  const base = createEmptySceneDocument({ formatId: 'bedrock_entity', name: 'phys_rig' })
  const makeCube = (id: string, parentId: string, yFrom: number, yTo: number): CubeNode => ({
    kind: 'cube',
    id,
    name: id,
    parentId,
    from: [-1, yFrom, -1],
    to: [1, yTo, 1],
    origin: [0, (yFrom + yTo) * 0.5, 0],
    rotation: [0, 0, 0],
    inflate: 0,
    stretch: [1, 1, 1],
    boxUv: false,
    uvOffset: [0, 0],
    mirrorUv: false,
    faces: createEmptyCubeFaces(null),
    colorIndex: 0,
    visible: true,
    locked: false,
    export: true
  })
  const nodes: Record<string, SceneNode> = {
    b_pelvis: {
      kind: 'group',
      id: 'b_pelvis',
      name: 'pelvis',
      parentId: null,
      origin: [0, 12, 0],
      rotation: [0, 15, 0],
      mirrorUv: false,
      reset: false,
      colorIndex: 0,
      visible: true,
      locked: false,
      export: true,
      children: ['b_arm', 'b_cape_0']
    } as BoneGroupNode,
    b_arm: {
      kind: 'group',
      id: 'b_arm',
      name: 'arm_r',
      parentId: 'b_pelvis',
      origin: [4, 20, 0],
      rotation: [10, 0, -20],
      mirrorUv: false,
      reset: false,
      colorIndex: 0,
      visible: true,
      locked: false,
      export: true,
      children: ['b_weapon']
    } as BoneGroupNode,
    b_weapon: {
      kind: 'group',
      id: 'b_weapon',
      name: 'weapon',
      parentId: 'b_arm',
      origin: [4, 12, -3],
      rotation: [5, 25, -10],
      mirrorUv: false,
      reset: false,
      colorIndex: 0,
      visible: true,
      locked: false,
      export: true,
      children: ['c_weapon']
    } as BoneGroupNode,
    c_weapon: makeCube('c_weapon', 'b_weapon', 10, 14),
    b_cape_0: {
      kind: 'group',
      id: 'b_cape_0',
      name: 'cape_0',
      parentId: 'b_pelvis',
      origin: [0, 22, 2],
      rotation: [0, 0, 0],
      mirrorUv: false,
      reset: false,
      colorIndex: 0,
      visible: true,
      locked: false,
      export: true,
      children: ['b_cape_1', 'c_cape_0']
    } as BoneGroupNode,
    c_cape_0: makeCube('c_cape_0', 'b_cape_0', 17, 22),
    b_cape_1: {
      kind: 'group',
      id: 'b_cape_1',
      name: 'cape_1',
      parentId: 'b_cape_0',
      origin: [0, 16, 2],
      rotation: [0, 0, 0],
      mirrorUv: false,
      reset: false,
      colorIndex: 0,
      visible: true,
      locked: false,
      export: true,
      children: ['c_cape_1']
    } as BoneGroupNode,
    c_cape_1: makeCube('c_cape_1', 'b_cape_1', 10, 16)
  }
  return { ...base, rootNodes: ['b_pelvis'], nodes }
}

function makeSwingClip(): AnimationClip {
  return {
    id: 'clip_swing',
    name: 'swing',
    loop: 'loop',
    override: false,
    length: 1.0,
    snapping: 30,
    tracks: [
      {
        boneName: 'pelvis',
        channel: 'position',
        keyframes: [
          {
            id: 'p0',
            time: 0,
            interpolation: 'linear',
            uniform: false,
            dataPoints: [{ pre: [0, 0, 0] }]
          },
          {
            id: 'p1',
            time: 0.5,
            interpolation: 'linear',
            uniform: false,
            dataPoints: [{ pre: [6, 2, -4] }]
          },
          {
            id: 'p2',
            time: 1.0,
            interpolation: 'linear',
            uniform: false,
            dataPoints: [{ pre: [0, 0, 0] }]
          }
        ]
      },
      {
        boneName: 'arm_r',
        channel: 'rotation',
        keyframes: [
          {
            id: 'r0',
            time: 0,
            interpolation: 'linear',
            uniform: false,
            dataPoints: [{ pre: [0, 0, 0] }]
          },
          {
            id: 'r1',
            time: 0.5,
            interpolation: 'linear',
            uniform: false,
            dataPoints: [{ pre: [-45, 20, 15] }]
          },
          {
            id: 'r2',
            time: 1.0,
            interpolation: 'linear',
            uniform: false,
            dataPoints: [{ pre: [0, 0, 0] }]
          }
        ]
      },
      {
        boneName: 'weapon',
        channel: 'position',
        keyframes: [
          {
            id: 'wp0',
            time: 0,
            interpolation: 'linear',
            uniform: false,
            dataPoints: [{ pre: [1, -1, 0.5] }]
          }
        ]
      },
      {
        boneName: 'weapon',
        channel: 'rotation',
        keyframes: [
          {
            id: 'wr0',
            time: 0,
            interpolation: 'linear',
            uniform: false,
            dataPoints: [{ pre: [15, -20, 30] }]
          }
        ]
      }
    ],
    effects: []
  }
}

describe('rig-meta physics & audio sidecar validation', () => {
  it('validates optional physicsCollider, secondaryChains, and audioTrackByClip while rejecting invalid values', () => {
    const doc = makeHierarchyDoc()
    const baseMeta = inferRigPhysicsMeta(doc)
    const collider: RigPhysicsColliderConfig = {
      halfExtents: [2, 3, 2],
      offset: [0, 1, 0],
      restitution: 0.4,
      friction: 0.65,
      linearDamping: 0.1,
      angularDamping: 0.2,
      density: 1.5
    }
    const chain: RigSecondarySpringChain = {
      id: 'cape_chain',
      rootBoneName: 'pelvis',
      boneNames: ['cape_0', 'cape_1'],
      stiffness: 0.6,
      damping: 0.4,
      gravityScale: 1.0,
      windVec: [0, 0, 20],
      dragFactor: 0.5,
      maxAngleDeg: 55
    }
    const audio: ClipAudioBinding = {
      filePath: 'sounds/combat/slash.ogg',
      offsetSec: 0.12,
      volume: 0.85,
      muted: false
    }
    const sidecar: RigSidecarDocument = {
      version: 1,
      sourceKind: 'project',
      modelKey: 'project:models/hero.geo.json',
      rigMeta: { ...baseMeta, physicsCollider: collider, secondaryChains: [chain] },
      audioTrackByClip: { swing: audio }
    }
    const ok = validateRigSidecarDocument(sidecar)
    expect(ok.valid).toBe(true)

    const badCollider = validateRigPhysicsMeta({
      ...baseMeta,
      physicsCollider: { ...collider, halfExtents: [0, 2, 2] }
    })
    expect(badCollider.valid).toBe(false)

    const badChain = validateRigPhysicsMeta({
      ...baseMeta,
      secondaryChains: [{ ...chain, maxAngleDeg: 220 }]
    })
    expect(badChain.valid).toBe(false)

    const badAudio = validateRigSidecarDocument({
      ...sidecar,
      audioTrackByClip: { swing: { ...audio, volume: 3.5 } }
    })
    expect(badAudio.valid).toBe(false)
  })
})

describe('ballistics parabolic arc solver', () => {
  it('solves exact launch velocity and flight time from apex and target in Bedrock pixel units', () => {
    expect(DEFAULT_PX_PER_METER).toBe(16)
    expect(DEFAULT_MC_GRAVITY_PX_S2).toBe(-512)
    expect(DEFAULT_EARTH_GRAVITY_PX_S2).toBeCloseTo(-156.96, 2)

    const startPos: Vec3 = [0, 16, 0]
    const apexPos: Vec3 = [12, 48, -6]
    const targetPos: Vec3 = [32, 0, -16]
    const sol = solveParabolicArcFromApex({
      startPos,
      apexPos,
      targetPos,
      gravityY: DEFAULT_MC_GRAVITY_PX_S2,
      sampleCount: 32
    })

    const g = Math.abs(DEFAULT_MC_GRAVITY_PX_S2)
    const t = sol.flightTimeSec
    const endX = startPos[0] + sol.launchVelocity[0] * t
    const endY = startPos[1] + sol.launchVelocity[1] * t - 0.5 * g * t * t
    const endZ = startPos[2] + sol.launchVelocity[2] * t
    expect(endX).toBeCloseTo(targetPos[0], 4)
    expect(endY).toBeCloseTo(targetPos[1], 4)
    expect(endZ).toBeCloseTo(targetPos[2], 4)

    const apexY =
      startPos[1] + sol.launchVelocity[1] * sol.timeToApexSec - 0.5 * g * sol.timeToApexSec ** 2
    expect(apexY).toBeCloseTo(48, 4)
    expect(sol.previewPoints).toHaveLength(32)
    expect(sol.previewPoints[0]).toEqual(startPos)
    expect(sol.previewPoints[31]?.[0]).toBeCloseTo(targetPos[0], 4)
    expect(sol.previewPoints[31]?.[1]).toBeCloseTo(targetPos[1], 4)
    expect(sol.elevationDeg).toBeGreaterThan(0)

    const targetSol = solveParabolicArcFromTarget({
      startPos: [0, 0, 0],
      targetPos: [24, 8, 12],
      arcHeightOffset: 16,
      gravityY: DEFAULT_EARTH_GRAVITY_PX_S2
    })
    expect(targetSol.apexPos[1]).toBeCloseTo(24, 4)
    expect(targetSol.launchSpeed).toBeGreaterThan(0)
  })
})

describe('space-switch pose invariance', () => {
  const quatAlignDot = (a: Vec4, b: Vec4): number =>
    Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])

  it('preserves world position and orientation across local <-> world <-> parent_override (< 1e-4)', () => {
    const doc = makeHierarchyDoc()
    const clip = makeSwingClip()
    const posesAt05 = evaluateClipPose(clip, 0.5, { doc })
    const fkMap = solveSceneForwardKinematics(doc, { poses: posesAt05 })
    const expectedFk = [...fkMap.values()].find((f) => f.boneName === 'weapon')!

    const toWorld = switchBoneTransformSpace({
      doc,
      clip,
      boneName: 'weapon',
      time: 0.5,
      fromSpace: 'local',
      toSpace: 'world'
    })
    expect(
      Math.hypot(
        toWorld.position[0] - expectedFk.worldPos[0],
        toWorld.position[1] - expectedFk.worldPos[1],
        toWorld.position[2] - expectedFk.worldPos[2]
      )
    ).toBeLessThan(1e-4)

    const toOverride = switchBoneTransformSpace({
      doc,
      clip,
      boneName: 'weapon',
      time: 0.5,
      fromSpace: 'local',
      toSpace: { kind: 'parent_override', parentBoneName: 'pelvis' }
    })
    expect(quatAlignDot(toOverride.worldQuat, expectedFk.worldQuat)).toBeGreaterThan(0.99999)

    const backFromOverride = switchBoneTransformSpace({
      doc,
      clip,
      boneName: 'weapon',
      time: 0.5,
      fromSpace: { kind: 'parent_override', parentBoneName: 'pelvis' },
      toSpace: 'local',
      basePoses: new Map([
        ['weapon', { position: toOverride.position, rotationDeg: toOverride.rotationDeg }]
      ])
    })
    expect(
      Math.hypot(
        backFromOverride.worldPos[0] - expectedFk.worldPos[0],
        backFromOverride.worldPos[1] - expectedFk.worldPos[1],
        backFromOverride.worldPos[2] - expectedFk.worldPos[2]
      )
    ).toBeLessThan(1e-4)
    expect(quatAlignDot(backFromOverride.worldQuat, expectedFk.worldQuat)).toBeGreaterThan(0.99999)

    const bakedClip = bakeBoneTransformSpaceRange({
      doc,
      clip,
      boneName: 'weapon',
      startTime: 0,
      endTime: 1,
      fromSpace: 'local',
      toSpace: 'local',
      fps: 24,
      referenceTime: 0
    })
    const fkRef = [
      ...solveSceneForwardKinematics(doc, { poses: evaluateClipPose(clip, 0, { doc }) }).values()
    ].find((f) => f.boneName === 'weapon')!
    for (const sampleT of [0, 0.25, 0.5, 0.75, 1.0]) {
      const fkAfter = [
        ...solveSceneForwardKinematics(doc, {
          poses: evaluateClipPose(bakedClip, sampleT, { doc })
        }).values()
      ].find((f) => f.boneName === 'weapon')!
      expect(
        Math.hypot(
          fkAfter.worldPos[0] - fkRef.worldPos[0],
          fkAfter.worldPos[1] - fkRef.worldPos[1],
          fkAfter.worldPos[2] - fkRef.worldPos[2]
        )
      ).toBeLessThan(1e-3)
      expect(quatAlignDot(fkAfter.worldQuat, fkRef.worldQuat)).toBeGreaterThan(0.9999)
    }
  })
})

describe('secondary spring chain solver', () => {
  it('stays neutral at rest without forces and deflects, clamps maxAngleDeg, and bakes under wind/motion', () => {
    const doc = makeHierarchyDoc()
    const staticClip: AnimationClip = { ...makeSwingClip(), tracks: [] }
    const neutralChain: RigSecondarySpringChain = {
      id: 'cape',
      rootBoneName: 'pelvis',
      boneNames: ['cape_0', 'cape_1'],
      stiffness: 0.7,
      damping: 0.6,
      gravityScale: 0,
      windVec: [0, 0, 0],
      dragFactor: 0.5,
      maxAngleDeg: 40
    }
    const neutralSim = simulateSecondarySpringChain({
      doc,
      clip: staticClip,
      chain: neutralChain,
      fps: 30,
      preRollCycles: 0
    })
    expect(neutralSim.frames.length).toBeGreaterThan(10)
    for (const f of neutralSim.frames) {
      for (const b of f.bones) {
        expect(Math.hypot(b.rotationDeg[0], b.rotationDeg[1], b.rotationDeg[2])).toBeLessThan(1e-3)
      }
    }

    const activeChain: RigSecondarySpringChain = {
      ...neutralChain,
      gravityScale: 1,
      windVec: [0, 0, 800],
      maxAngleDeg: 35
    }
    const activeSim = simulateSecondarySpringChain({
      doc,
      clip: makeSwingClip(),
      chain: activeChain,
      fps: 60
    })
    const maxRot = Math.max(
      ...activeSim.frames.flatMap((f) =>
        f.bones.map((b) => Math.hypot(b.rotationDeg[0], b.rotationDeg[1], b.rotationDeg[2]))
      )
    )
    expect(maxRot).toBeGreaterThan(2)
    for (const f of activeSim.frames) {
      for (const b of f.bones) {
        const q = quatFromEuler(b.rotationDeg, 'ZYX')
        const angleDeg = (2 * Math.acos(Math.min(1, Math.abs(q[3]))) * 180) / Math.PI
        expect(angleDeg).toBeLessThanOrEqual(80)
      }
    }

    const baked = bakeSecondaryChainToClip({
      doc,
      clip: makeSwingClip(),
      chain: activeChain,
      fps: 60,
      rotToleranceDeg: 1.0
    })
    const capeTrack = baked.tracks.find((t) => t.boneName === 'cape_0' && t.channel === 'rotation')
    expect(capeTrack).toBeDefined()
    expect(capeTrack!.keyframes.length).toBeGreaterThanOrEqual(2)
    expect(capeTrack!.keyframes.length).toBeLessThan(activeSim.frames.length)
    expect(capeTrack!.keyframes.every((kf) => kf.interpolation === 'linear')).toBe(true)

    // 二次重烘保持幂等，不叠罗汉放大摆幅
    const rebaked = bakeSecondaryChainToClip({
      doc,
      clip: baked,
      chain: activeChain,
      fps: 60,
      rotToleranceDeg: 1.0
    })
    const rebakedTrack = rebaked.tracks.find(
      (t) => t.boneName === 'cape_0' && t.channel === 'rotation'
    )
    expect(rebakedTrack).toEqual(capeTrack)
  })

  it('survives MC -512 gravity at default stiffness, avoids omega discontinuity, prevents chest clipping, and keeps horizontal leaf rest direction neutral', () => {
    const base = createEmptySceneDocument({ formatId: 'bedrock_entity', name: 'cape_torso_rig' })
    const makeCube = (id: string, parentId: string, from: Vec3, to: Vec3): CubeNode => ({
      kind: 'cube',
      id,
      name: id,
      parentId,
      from,
      to,
      origin: [0, 0, 0],
      rotation: [0, 0, 0],
      inflate: 0,
      stretch: [1, 1, 1],
      boxUv: false,
      uvOffset: [0, 0],
      mirrorUv: false,
      faces: createEmptyCubeFaces(null),
      colorIndex: 0,
      visible: true,
      locked: false,
      export: true
    })
    const doc: SceneDocument = {
      ...base,
      rootNodes: ['b_body'],
      nodes: {
        b_body: {
          kind: 'group',
          id: 'b_body',
          name: 'body',
          parentId: null,
          origin: [0, 24, 0],
          rotation: [0, 0, 0],
          mirrorUv: false,
          reset: false,
          colorIndex: 0,
          visible: true,
          locked: false,
          export: true,
          children: ['c_body', 'b_cape', 'b_tail']
        },
        c_body: makeCube('c_body', 'b_body', [-4, 12, -2], [4, 24, 2]),
        b_cape: {
          kind: 'group',
          id: 'b_cape',
          name: 'cape_0',
          parentId: 'b_body',
          origin: [0, 23, 2],
          rotation: [0, 0, 0],
          mirrorUv: false,
          reset: false,
          colorIndex: 0,
          visible: true,
          locked: false,
          export: true,
          children: ['c_cape']
        },
        c_cape: makeCube('c_cape', 'b_cape', [-3, 13, 1.5], [3, 23, 2.5]),
        b_tail: {
          kind: 'group',
          id: 'b_tail',
          name: 'tail_leaf',
          parentId: 'b_body',
          origin: [0, 14, 2],
          rotation: [0, 0, 0],
          mirrorUv: false,
          reset: false,
          colorIndex: 0,
          visible: true,
          locked: false,
          export: true,
          children: ['c_tail']
        },
        c_tail: makeCube('c_tail', 'b_tail', [-1, 13, 2], [1, 15, 10])
      }
    }
    const staticClip: AnimationClip = { ...makeSwingClip(), tracks: [] }

    // 1. 默认刚度 0.45 在 -512 MC 重力下自然下垂且不被直接拍死到 maxAngleDeg
    const tailSim = simulateSecondarySpringChain({
      doc,
      clip: staticClip,
      chain: {
        id: 'tail',
        rootBoneName: 'body',
        boneNames: ['tail_leaf'],
        stiffness: 0.45,
        damping: 0.5,
        gravityScale: 1,
        windVec: [0, 0, 0],
        dragFactor: 0.2,
        maxAngleDeg: 60
      },
      fps: 60,
      preRollCycles: 1
    })
    const tailLastRot = tailSim.frames.at(-1)!.bones[0]!.rotationDeg
    const tailMag = Math.hypot(...tailLastRot)
    expect(tailMag).toBeGreaterThan(5)
    expect(tailMag).toBeLessThan(45)

    // 2. 无重力无风时水平叶骨 tail_leaf 静止角度为 0（inferLeafDirection 不偏向下）
    const tailZeroG = simulateSecondarySpringChain({
      doc,
      clip: staticClip,
      chain: {
        id: 'tail_zero',
        rootBoneName: 'body',
        boneNames: ['tail_leaf'],
        stiffness: 0.5,
        damping: 0.5,
        gravityScale: 0,
        windVec: [0, 0, 0],
        dragFactor: 0.2,
        maxAngleDeg: 45
      },
      fps: 30,
      preRollCycles: 0
    })
    expect(Math.hypot(...tailZeroG.frames.at(-1)!.bones[0]!.rotationDeg)).toBeLessThan(1e-3)

    // 3. 前向强风吹披风时防穿模约束阻止披风向前穿透 body 胸腔（worldTip.z >= 1.95）
    const capeWindSim = simulateSecondarySpringChain({
      doc,
      clip: staticClip,
      chain: {
        id: 'cape_clip',
        rootBoneName: 'body',
        boneNames: ['cape_0'],
        stiffness: 0.35,
        damping: 0.5,
        gravityScale: 1,
        windVec: [0, 0, -1500],
        dragFactor: 0.2,
        maxAngleDeg: 65
      },
      fps: 60,
      preRollCycles: 1
    })
    for (const f of capeWindSim.frames) {
      const b = f.bones[0]!
      const fk = solveSceneForwardKinematics(doc, {
        poses: new Map([['cape_0', { rotationDeg: b.rotationDeg }]])
      })
      const capeFk = fk.get('b_cape')!
      const tipWorld = mat4TransformPoint(capeFk.worldMat, [0, -5, 0])
      expect(tipWorld[2]).toBeGreaterThanOrEqual(1.9)
    }

    // 4. stiffness 1.0 -> 1.01 连续无骤降
    const sim10 = simulateSecondarySpringChain({
      doc,
      clip: staticClip,
      chain: {
        id: 's10',
        rootBoneName: 'body',
        boneNames: ['tail_leaf'],
        stiffness: 1.0,
        damping: 0.5,
        gravityScale: 1,
        windVec: [0, 0, 0],
        dragFactor: 0.2,
        maxAngleDeg: 60
      },
      fps: 60,
      preRollCycles: 1
    })
    const sim101 = simulateSecondarySpringChain({
      doc,
      clip: staticClip,
      chain: {
        id: 's101',
        rootBoneName: 'body',
        boneNames: ['tail_leaf'],
        stiffness: 1.01,
        damping: 0.5,
        gravityScale: 1,
        windVec: [0, 0, 0],
        dragFactor: 0.2,
        maxAngleDeg: 60
      },
      fps: 60,
      preRollCycles: 1
    })
    const deg10 = Math.hypot(...sim10.frames.at(-1)!.bones[0]!.rotationDeg)
    const deg101 = Math.hypot(...sim101.frames.at(-1)!.bones[0]!.rotationDeg)
    expect(Math.abs(deg101 - deg10)).toBeLessThan(1.0)
  })
})

describe('world-local-convert, space-switch range guards, and ballistics validation', () => {
  it('converts world samples with launchTimeSec and non-zero static bone rotation without Euler drift', () => {
    const doc = makeHierarchyDoc()
    const clip = makeSwingClip()
    const targetTime = 0.5
    const fk = solveSceneForwardKinematics(doc, {
      poses: evaluateClipPose(clip, targetTime, { doc })
    })
    const weaponFk = fk.get('b_weapon')!
    const converted = convertWorldSamplesToLocalDelta({
      doc,
      boneName: 'weapon',
      baseClip: clip,
      launchTimeSec: 0.5,
      samples: [{ time: 0, position: weaponFk.worldPos, rotationQuat: weaponFk.worldQuat }]
    })
    expect(converted).toHaveLength(1)
    expect(converted[0]!.time).toBe(0.5)
    expect(Math.hypot(...converted[0]!.positionDelta)).toBeCloseTo(1.5, 2)
    const weaponNode = doc.nodes['b_weapon'] as BoneGroupNode
    const staticQ = quatFromEuler(weaponNode.rotation, 'ZYX')
    const deltaQ = quatFromEuler(converted[0]!.rotationDeltaDeg, 'ZYX')
    const reconLocalQ = quatNormalize(quatMultiply(staticQ, deltaQ))
    const parentFk = fk.get('b_arm')!
    const reconWorldQ = quatNormalize(quatMultiply(parentFk.worldQuat, reconLocalQ))
    const dot = Math.abs(
      reconWorldQ[0] * weaponFk.worldQuat[0] +
        reconWorldQ[1] * weaponFk.worldQuat[1] +
        reconWorldQ[2] * weaponFk.worldQuat[2] +
        reconWorldQ[3] * weaponFk.worldQuat[3]
    )
    expect(dot).toBeGreaterThan(0.99999)
  })

  it('guards space-switch range single-point, unique IDs, clip.length extension, and parent_override cycles', () => {
    const doc = makeHierarchyDoc()
    const clip = makeSwingClip()
    const singlePoint = bakeBoneTransformSpaceRange({
      doc,
      clip,
      boneName: 'weapon',
      startTime: 0.5,
      endTime: 0.5,
      fromSpace: 'local',
      toSpace: 'local',
      fps: 24
    })
    const posTrack = singlePoint.tracks.find(
      (t) => t.boneName === 'weapon' && t.channel === 'position'
    )!
    expect(posTrack.keyframes.filter((k) => Math.abs(k.time - 0.5) < 1e-4)).toHaveLength(1)

    const extended = bakeBoneTransformSpaceRange({
      doc,
      clip: singlePoint,
      boneName: 'weapon',
      startTime: 0.8,
      endTime: 1.6,
      fromSpace: 'local',
      toSpace: 'local',
      fps: 10
    })
    expect(extended.length).toBe(1.6)
    const extTrack = extended.tracks.find(
      (t) => t.boneName === 'weapon' && t.channel === 'position'
    )!
    const ids = extTrack.keyframes.map((k) => k.id)
    expect(new Set(ids).size).toBe(ids.length)

    // 自环或后代覆盖不崩溃
    const cycleSafe = switchBoneTransformSpace({
      doc,
      clip,
      boneName: 'arm_r',
      time: 0.5,
      fromSpace: 'local',
      toSpace: { kind: 'parent_override', parentBoneName: 'weapon' }
    })
    expect(Number.isFinite(cycleSafe.position[0])).toBe(true)
  })

  it('rejects non-negative or NaN gravity in ballistics solver', () => {
    expect(() =>
      solveParabolicArcFromApex({
        startPos: [0, 0, 0],
        apexPos: [5, 10, 0],
        targetPos: [10, 0, 0],
        gravityY: 0
      })
    ).toThrow(RangeError)
    expect(() =>
      solveParabolicArcFromTarget({
        startPos: [0, 0, 0],
        targetPos: [10, 0, 0],
        arcHeightOffset: 5,
        gravityY: 512
      })
    ).toThrow(RangeError)
    expect(() =>
      solveParabolicArcFromTarget({
        startPos: [0, 0, 0],
        targetPos: [10, 0, 0],
        arcHeightOffset: 5,
        gravityY: Number.NaN
      })
    ).toThrow(RangeError)
  })
})

function makeTwoHandedHumanoidDoc(): SceneDocument {
  const base = createEmptySceneDocument({ formatId: 'bedrock_entity', name: 'two_hand_rig' })
  const makeGroup = (
    id: string,
    name: string,
    parentId: string | null,
    origin: Vec3,
    children: string[] = []
  ): BoneGroupNode => ({
    kind: 'group',
    id,
    name,
    parentId,
    origin,
    rotation: [0, 0, 0],
    mirrorUv: false,
    reset: false,
    colorIndex: 0,
    visible: true,
    locked: false,
    export: true,
    children
  })
  const makeCube = (id: string, parentId: string, from: Vec3, to: Vec3): CubeNode => ({
    kind: 'cube',
    id,
    name: id,
    parentId,
    from,
    to,
    origin: [0, 0, 0],
    rotation: [0, 0, 0],
    inflate: 0,
    stretch: [1, 1, 1],
    boxUv: false,
    uvOffset: [0, 0],
    mirrorUv: false,
    faces: createEmptyCubeFaces(null),
    colorIndex: 0,
    visible: true,
    locked: false,
    export: true
  })
  const nodes: Record<string, SceneNode> = {
    b_root: makeGroup('b_root', 'root', null, [0, 0, 0], ['b_waist']),
    b_waist: makeGroup('b_waist', 'waist', 'b_root', [0, 12, 0], ['b_torso_mid']),
    b_torso_mid: makeGroup(
      'b_torso_mid',
      'torsoMid',
      'b_waist',
      [0, 16, 0],
      ['c_torso_mid', 'b_torso_upper']
    ),
    c_torso_mid: makeCube('c_torso_mid', 'b_torso_mid', [-4, 12, -2], [4, 24, 2]),
    b_torso_upper: makeGroup(
      'b_torso_upper',
      'torsoUpper',
      'b_torso_mid',
      [0, 20, 0],
      ['b_arm_r', 'b_arm_l']
    ),
    b_arm_r: makeGroup(
      'b_arm_r',
      'rightArm',
      'b_torso_upper',
      [-5, 22, 0],
      ['b_forearm_r', 'c_arm_r']
    ),
    c_arm_r: makeCube('c_arm_r', 'b_arm_r', [-7, 16, -2], [-3, 22, 2]),
    b_forearm_r: makeGroup(
      'b_forearm_r',
      'rightForearm',
      'b_arm_r',
      [-5, 16, 0],
      ['b_weapon', 'c_forearm_r']
    ),
    c_forearm_r: makeCube('c_forearm_r', 'b_forearm_r', [-7, 10, -2], [-3, 16, 2]),
    b_weapon: makeGroup('b_weapon', 'weapon', 'b_forearm_r', [-5, 11, -3], ['c_weapon']),
    c_weapon: makeCube('c_weapon', 'b_weapon', [-6, 10, -10], [-4, 12, 0]),
    b_arm_l: makeGroup(
      'b_arm_l',
      'leftArm',
      'b_torso_upper',
      [5, 22, 0],
      ['b_forearm_l', 'c_arm_l']
    ),
    c_arm_l: makeCube('c_arm_l', 'b_arm_l', [3, 16, -2], [7, 22, 2]),
    b_forearm_l: makeGroup(
      'b_forearm_l',
      'leftForearm',
      'b_arm_l',
      [5, 16, 0],
      ['b_hand_l', 'c_forearm_l']
    ),
    c_forearm_l: makeCube('c_forearm_l', 'b_forearm_l', [3, 10, -2], [7, 16, 2]),
    b_hand_l: makeGroup('b_hand_l', 'leftHand', 'b_forearm_l', [5, 11, 0], ['c_hand_l']),
    c_hand_l: makeCube('c_hand_l', 'b_hand_l', [4, 10, -1], [6, 12, 1])
  }
  return { ...base, rootNodes: ['b_root'], nodes }
}

describe('ik_follow range IK attachment baker', () => {
  it('tracks weapon localOffset across slash with < 0.1px error, rotation-only tracks, and sub-range merge', () => {
    const doc = makeTwoHandedHumanoidDoc()
    const rigMeta = inferRigPhysicsMeta(doc)
    const slashClip: AnimationClip = {
      id: 'clip_two_hand',
      name: 'two_hand_slash',
      loop: 'once',
      override: false,
      length: 1.0,
      snapping: 30,
      tracks: [
        {
          boneName: 'rightArm',
          channel: 'rotation',
          keyframes: [
            {
              id: 'r0',
              time: 0,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [-35, -15, 0] }]
            },
            {
              id: 'r1',
              time: 0.5,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [-60, 15, 0] }]
            },
            {
              id: 'r2',
              time: 1.0,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [-25, -5, 0] }]
            }
          ]
        },
        {
          boneName: 'leftArm',
          channel: 'rotation',
          keyframes: [
            {
              id: 'l0',
              time: 0,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [-10, 0, 0] }]
            },
            {
              id: 'l1',
              time: 1.0,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [-10, 0, 0] }]
            }
          ]
        }
      ],
      effects: []
    }
    const localOffset: Vec3 = [8, 3, -1]
    const baked = bakeIkFollowToClip({
      doc,
      clip: slashClip,
      rigMeta,
      chain: 'arm_l',
      referenceBone: 'weapon',
      localOffset,
      startTimeSec: 0,
      endTimeSec: 1.0,
      sampleFps: 30,
      rotToleranceDeg: 0.15,
      lockTorso: true
    })

    // 绝不向四肢骨写入 position 轨
    expect(baked.tracks.some((t) => t.boneName === 'leftArm' && t.channel === 'position')).toBe(
      false
    )
    expect(baked.tracks.some((t) => t.boneName === 'leftForearm' && t.channel === 'position')).toBe(
      false
    )

    // 挥斩全程副手末端偏移误差 < 0.1px
    let maxErr = 0
    for (let i = 0; i <= 20; i++) {
      const t = i / 20
      const fk = solveSceneForwardKinematics(doc, { poses: evaluateClipPose(baked, t, { doc }) })
      const targetWorld = mat4TransformPoint(fk.get('b_weapon')!.worldMat, localOffset)
      const handWorld = fk.get('b_hand_l')!.worldPos
      const err = Math.hypot(
        handWorld[0] - targetWorld[0],
        handWorld[1] - targetWorld[1],
        handWorld[2] - targetWorld[2]
      )
      if (err > maxErr) maxErr = err
    }
    expect(maxErr).toBeLessThan(0.1)

    // 缺省 localOffset 自动在 startTimeSec 采样并保留区间外关键帧
    const subBaked = bakeIkFollowToClip({
      doc,
      clip: slashClip,
      rigMeta,
      chain: 'arm_l',
      referenceBone: 'weapon',
      startTimeSec: 0.25,
      endTimeSec: 0.75,
      sampleFps: 20,
      rotToleranceDeg: 0.5
    })
    const leftArmRot = subBaked.tracks.find(
      (t) => t.boneName === 'leftArm' && t.channel === 'rotation'
    )!
    expect(leftArmRot.keyframes[0]?.time).toBe(0)
    expect(leftArmRot.keyframes.at(-1)?.time).toBe(1.0)
    expect(leftArmRot.keyframes[0]?.dataPoints[0]?.pre).toEqual([-10, 0, 0])
  })

  it('respects stanceBasePose, lockedBones override, and rejects circular referenceBone dependencies', () => {
    const doc = makeTwoHandedHumanoidDoc()
    const rigMeta = { ...inferRigPhysicsMeta(doc), lockedBones: ['leftArm'] }
    const stance: StanceBasePoseConfig = {
      enabled: true,
      squatDepth: 0,
      boneOffsets: {
        leftArm: { rotation: [-15, 5, 0] },
        leftForearm: { rotation: [20, 0, 0] }
      }
    }
    const clip: AnimationClip = {
      id: 'clip_stance',
      name: 'stance_follow',
      loop: 'once',
      override: false,
      length: 0.5,
      snapping: 30,
      tracks: [
        {
          boneName: 'rightArm',
          channel: 'rotation',
          keyframes: [
            {
              id: 'a0',
              time: 0,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [-30, -10, 0] }]
            },
            {
              id: 'a1',
              time: 0.5,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [-50, 10, 0] }]
            }
          ]
        }
      ],
      effects: []
    }
    const localOffset: Vec3 = [8, 3, -1]

    // 覆盖 lockedBones: [] 临时解锁，且与 stanceBasePose 合成/扣除一致
    const unlocked = bakeIkFollowToClip({
      doc,
      clip,
      rigMeta,
      stanceBasePose: stance,
      chain: 'arm_l',
      referenceBone: 'weapon',
      localOffset,
      startTimeSec: 0,
      endTimeSec: 0.5,
      sampleFps: 20,
      rotToleranceDeg: 0.2,
      lockedBones: []
    })
    const posesMid = evaluateClipPose(unlocked, 0.25, { doc })
    composePoseWithStance(posesMid, stance, { doc })
    const fkMid = solveSceneForwardKinematics(doc, { poses: posesMid })
    const targetMid = mat4TransformPoint(fkMid.get('b_weapon')!.worldMat, localOffset)
    const handMid = fkMid.get('b_hand_l')!.worldPos
    expect(
      Math.hypot(handMid[0] - targetMid[0], handMid[1] - targetMid[1], handMid[2] - targetMid[2])
    ).toBeLessThan(0.2)

    // 继承 rigMeta.lockedBones=['leftArm'] 时绝不写 leftArm 轨道
    const locked = bakeIkFollowToClip({
      doc,
      clip,
      rigMeta,
      chain: 'arm_l',
      referenceBone: 'weapon',
      localOffset,
      startTimeSec: 0,
      endTimeSec: 0.5
    })
    expect(locked.tracks.some((t) => t.boneName === 'leftArm')).toBe(false)

    // 循环依赖防呆：参考骨在目标链内报错；lockTorso=false 且参考骨在胸腔子树下报错
    expect(() =>
      bakeIkFollowToClip({
        doc,
        clip,
        rigMeta,
        chain: 'arm_l',
        referenceBone: 'leftHand',
        startTimeSec: 0,
        endTimeSec: 0.5
      })
    ).toThrow(RangeError)
    expect(() =>
      bakeIkFollowToClip({
        doc,
        clip,
        rigMeta,
        chain: 'arm_l',
        referenceBone: 'weapon',
        startTimeSec: 0,
        endTimeSec: 0.5,
        lockTorso: false
      })
    ).toThrow(RangeError)
  })
})

describe('secondary spring upgrades: rigid isolation, branching tree, mass, additive, range & torsoMid', () => {
  function makeBranchAndAnchorDoc(): SceneDocument {
    const base = createEmptySceneDocument({ formatId: 'bedrock_entity', name: 'branch_rig' })
    const makeCube = (id: string, parentId: string, from: Vec3, to: Vec3): CubeNode => ({
      kind: 'cube',
      id,
      name: id,
      parentId,
      from,
      to,
      origin: [0, 0, 0],
      rotation: [0, 0, 0],
      inflate: 0,
      stretch: [1, 1, 1],
      boxUv: false,
      uvOffset: [0, 0],
      mirrorUv: false,
      faces: createEmptyCubeFaces(null),
      colorIndex: 0,
      visible: true,
      locked: false,
      export: true
    })
    const makeGroup = (
      id: string,
      name: string,
      parentId: string | null,
      origin: Vec3,
      children: string[] = []
    ): BoneGroupNode => ({
      kind: 'group',
      id,
      name,
      parentId,
      origin,
      rotation: [0, 0, 0],
      mirrorUv: false,
      reset: false,
      colorIndex: 0,
      visible: true,
      locked: false,
      export: true,
      children
    })
    return {
      ...base,
      rootNodes: ['b_torso'],
      nodes: {
        b_torso: makeGroup(
          'b_torso',
          'torsoMid',
          null,
          [0, 20, 0],
          ['c_torso', 'b_ribbon_root', 'b_sword']
        ),
        c_torso: makeCube('c_torso', 'b_torso', [-4, 12, -2], [4, 24, 2]),
        b_ribbon_root: makeGroup(
          'b_ribbon_root',
          'ribbon_root',
          'b_torso',
          [0, 22, 2],
          ['c_r0', 'b_ribbon_l', 'b_ribbon_r']
        ),
        c_r0: makeCube('c_r0', 'b_ribbon_root', [-1, 17, 1.5], [1, 22, 2.5]),
        b_ribbon_l: makeGroup('b_ribbon_l', 'ribbon_l', 'b_ribbon_root', [-3, 17, 2], ['c_rl']),
        c_rl: makeCube('c_rl', 'b_ribbon_l', [-4, 11, 1.5], [-2, 17, 2.5]),
        b_ribbon_r: makeGroup('b_ribbon_r', 'ribbon_r', 'b_ribbon_root', [3, 17, 2], ['c_rr']),
        c_rr: makeCube('c_rr', 'b_ribbon_r', [2, 11, 1.5], [4, 17, 2.5]),
        b_sword: makeGroup(
          'b_sword',
          'sword',
          'b_torso',
          [5, 16, 0],
          ['c_sword', 'b_guard', 'b_tip']
        ),
        c_sword: makeCube('c_sword', 'b_sword', [4, 8, -1], [6, 16, 1]),
        b_guard: makeGroup('b_guard', 'swordGuard', 'b_sword', [5, 14, 0], ['c_guard']),
        c_guard: makeCube('c_guard', 'b_guard', [3, 13, -1], [7, 15, 1]),
        b_tip: makeGroup('b_tip', 'swordTip', 'b_sword', [5, 2, 0], [])
      }
    }
  }

  it('isolates rigid bones by maxDepth, skips 0-cube anchors unless root, and filters excludeBones', () => {
    const doc = makeBranchAndAnchorDoc()
    const sword = doc.nodes['b_sword'] as BoneGroupNode
    const tip = doc.nodes['b_tip'] as BoneGroupNode
    expect(collectSpringChainBoneNames(doc, sword)).toEqual(['sword'])
    expect(collectSpringChainBoneNames(doc, sword, { maxDepth: 3 })).toEqual([
      'sword',
      'swordGuard'
    ])
    expect(
      collectSpringChainBoneNames(doc, sword, { maxDepth: 3, excludeBones: ['SWORDGUARD'] })
    ).toEqual(['sword'])
    // 显式作为根骨时不跳过 0-cube *Tip
    expect(collectSpringChainBoneNames(doc, tip, { maxDepth: 1 })).toEqual(['swordTip'])
  })

  it('simulates branching ribbon siblings symmetrically by true parentId and prevents torsoMid clipping', () => {
    const doc = makeBranchAndAnchorDoc()
    const staticClip: AnimationClip = { ...makeSwingClip(), tracks: [] }
    const sim = simulateSecondarySpringChain({
      doc,
      clip: staticClip,
      chain: {
        id: 'ribbons',
        rootBoneName: 'torsoMid',
        boneNames: ['ribbon_root', 'ribbon_l', 'ribbon_r'],
        stiffness: 0.4,
        damping: 0.5,
        gravityScale: 1,
        windVec: [0, 0, -1400],
        dragFactor: 0.2,
        maxAngleDeg: 60
      },
      fps: 60,
      preRollCycles: 1
    })
    const last = sim.frames.at(-1)!
    const left = last.bones.find((b) => b.boneName === 'ribbon_l')!
    const right = last.bones.find((b) => b.boneName === 'ribbon_r')!
    expect(Math.abs(left.rotationDeg[0] - right.rotationDeg[0])).toBeLessThan(0.5)
    expect(Math.abs(left.worldPos[0] + right.worldPos[0])).toBeLessThan(1e-3)
    // torsoMid 防穿模生效
    for (const f of sim.frames) {
      const rootSample = f.bones.find((b) => b.boneName === 'ribbon_root')!
      const fk = solveSceneForwardKinematics(doc, {
        poses: new Map([['ribbon_root', { rotationDeg: rootSample.rotationDeg }]])
      })
      const tipWorld = mat4TransformPoint(fk.get('b_ribbon_root')!.worldMat, [0, -5, 0])
      expect(tipWorld[2]).toBeGreaterThanOrEqual(1.85)
    }
  })

  it('supports mass scaling (mass=1 bit-exact), additive layering, and sub-range + stanceBasePose baking', () => {
    const doc = makeHierarchyDoc()
    const baseClip: AnimationClip = {
      ...makeSwingClip(),
      tracks: [
        {
          boneName: 'cape_0',
          channel: 'rotation',
          keyframes: [
            {
              id: 'c0',
              time: 0,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [25, 0, 0] }]
            },
            {
              id: 'c1',
              time: 1.0,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [25, 0, 0] }]
            }
          ]
        }
      ]
    }
    const baseChain: RigSecondarySpringChain = {
      id: 'cape_mass',
      rootBoneName: 'pelvis',
      boneNames: ['cape_0'],
      stiffness: 0.5,
      damping: 0.4,
      gravityScale: 1,
      windVec: [0, 0, 600],
      dragFactor: 0.2,
      maxAngleDeg: 60
    }
    const simDefault = simulateSecondarySpringChain({
      doc,
      clip: baseClip,
      chain: baseChain,
      fps: 60
    })
    const simMass1 = simulateSecondarySpringChain({
      doc,
      clip: baseClip,
      chain: { ...baseChain, mass: 1 },
      fps: 60
    })
    expect(simMass1.frames).toEqual(simDefault.frames)

    const simHeavy = simulateSecondarySpringChain({
      doc,
      clip: baseClip,
      chain: { ...baseChain, mass: 4 },
      fps: 60
    })
    const degLight = Math.hypot(...simMass1.frames.at(-1)!.bones[0]!.rotationDeg)
    const degHeavy = Math.hypot(...simHeavy.frames.at(-1)!.bones[0]!.rotationDeg)
    expect(Math.abs(degHeavy - degLight)).toBeGreaterThan(0.5)

    // additive 叠加模式保留既有 25° 基底，并支持子区间合并保留区间外关键帧
    const bakedAdditive = bakeSecondaryChainToClip({
      doc,
      clip: baseClip,
      chain: { ...baseChain, gravityScale: 0, windVec: [0, 0, 0] },
      fps: 30,
      startTimeSec: 0.2,
      endTimeSec: 0.8,
      ignoreChainRotationTracks: false
    })
    const tr = bakedAdditive.tracks.find(
      (t) => t.boneName === 'cape_0' && t.channel === 'rotation'
    )!
    expect(tr.keyframes[0]?.time).toBe(0)
    expect(tr.keyframes.at(-1)?.time).toBe(1.0)
    const midPose = evaluateClipPose(bakedAdditive, 0.5, { doc })
    expect(midPose.get('cape_0')?.rotationDeg?.[0]).toBeCloseTo(25, 1)

    // stanceBasePose 无力静止时零额外漂移
    const stance: StanceBasePoseConfig = {
      enabled: true,
      squatDepth: 0,
      boneOffsets: { cape_0: { rotation: [12, 0, 0] } }
    }
    const simStance = simulateSecondarySpringChain({
      doc,
      clip: baseClip,
      chain: { ...baseChain, gravityScale: 0, windVec: [0, 0, 0] },
      fps: 30,
      stanceBasePose: stance,
      ignoreChainRotationTracks: false
    })
    expect(simStance.frames.at(-1)!.bones[0]!.rotationDeg[0]).toBeCloseTo(25, 1)

    // 区间烘焙左边界前邻帧在 [-180, 180] 外（如 350°）时，以该帧为种子连续解缠，避免 360° 跳变
    const wrappedClip: AnimationClip = {
      ...baseClip,
      tracks: [
        {
          boneName: 'cape_0',
          channel: 'rotation',
          keyframes: [
            {
              id: 'w0',
              time: 0,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [350, 0, 0] }]
            },
            {
              id: 'w1',
              time: 1.0,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [350, 0, 0] }]
            }
          ]
        }
      ]
    }
    const wrappedBaked = bakeSecondaryChainToClip({
      doc,
      clip: wrappedClip,
      chain: { ...baseChain, gravityScale: 0, windVec: [0, 0, 0] },
      fps: 30,
      startTimeSec: 0.2,
      endTimeSec: 0.8,
      ignoreChainRotationTracks: false
    })
    const wrappedTrack = wrappedBaked.tracks.find(
      (t) => t.boneName === 'cape_0' && t.channel === 'rotation'
    )!
    const kfAtStart = wrappedTrack.keyframes.find((k) => Math.abs(k.time - 0.2) < 1e-4)!
    expect(kfAtStart.dataPoints[0]?.pre[0]).toBeCloseTo(350, 1)
  })

  it('syncs hasCustomScale during ik_follow when animated bone scale is non-unit', () => {
    const doc = makeTwoHandedHumanoidDoc()
    const rigMeta = inferRigPhysicsMeta(doc)
    const scaledClip: AnimationClip = {
      id: 'clip_scaled_follow',
      name: 'scaled_follow',
      loop: 'once',
      override: false,
      length: 0.5,
      snapping: 30,
      tracks: [
        {
          boneName: 'rightArm',
          channel: 'rotation',
          keyframes: [
            {
              id: 'sr0',
              time: 0,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [-35, -10, 0] }]
            },
            {
              id: 'sr1',
              time: 0.5,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [-50, 10, 0] }]
            }
          ]
        },
        {
          boneName: 'weapon',
          channel: 'scale',
          keyframes: [
            {
              id: 'ss0',
              time: 0,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [1.2, 1.2, 1.2] }]
            },
            {
              id: 'ss1',
              time: 0.5,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [1.2, 1.2, 1.2] }]
            }
          ]
        }
      ],
      effects: []
    }
    const localOffset: Vec3 = [6.5, 2.5, -1]
    const baked = bakeIkFollowToClip({
      doc,
      clip: scaledClip,
      rigMeta,
      chain: 'arm_l',
      referenceBone: 'weapon',
      localOffset,
      startTimeSec: 0,
      endTimeSec: 0.5,
      sampleFps: 20,
      rotToleranceDeg: 0.15
    })
    for (const t of [0, 0.25, 0.5]) {
      const fk = solveSceneForwardKinematics(doc, { poses: evaluateClipPose(baked, t, { doc }) })
      const targetWorld = mat4TransformPoint(fk.get('b_weapon')!.worldMat, localOffset)
      const handWorld = fk.get('b_hand_l')!.worldPos
      expect(
        Math.hypot(
          handWorld[0] - targetWorld[0],
          handWorld[1] - targetWorld[1],
          handWorld[2] - targetWorld[2]
        )
      ).toBeLessThan(0.15)
    }
  })

  it('handles ik_follow over-reach frames smoothly and aligns right-boundary Euler phase without 360-deg snap', () => {
    const doc = makeTwoHandedHumanoidDoc()
    const rigMeta = inferRigPhysicsMeta(doc)
    // 复现 0..0.22s 双持追武器（含超距帧）且区间外 0.237s 有原关键帧 [-38, 28, -46]
    const clip: AnimationClip = {
      id: 'clip_overreach_boundary',
      name: 'overreach_boundary',
      loop: 'once',
      override: false,
      length: 0.4,
      snapping: 30,
      tracks: [
        {
          boneName: 'rightArm',
          channel: 'rotation',
          keyframes: [
            {
              id: 'r0',
              time: 0,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [-30, 0, -45] }]
            },
            {
              id: 'r1',
              time: 0.12,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [-80, 60, -80] }]
            },
            {
              id: 'r2',
              time: 0.22,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [-40, 20, -20] }]
            }
          ]
        },
        {
          boneName: 'leftArm',
          channel: 'rotation',
          keyframes: [
            {
              id: 'l0',
              time: 0,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [-15, 10, -10] }]
            },
            {
              id: 'l_out',
              time: 0.237,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [-38, 28, -46] }]
            }
          ]
        }
      ],
      effects: []
    }
    const baked = bakeIkFollowToClip({
      doc,
      clip,
      rigMeta,
      chain: 'arm_l',
      referenceBone: 'weapon',
      localOffset: [0, 0, -8],
      startTimeSec: 0,
      endTimeSec: 0.22,
      sampleFps: 30,
      rotToleranceDeg: 0.5,
      lockTorso: true
    })
    const armTrack = baked.tracks.find((t) => t.boneName === 'leftArm' && t.channel === 'rotation')!
    expect(armTrack.keyframes.length).toBeGreaterThanOrEqual(3)
    const outIdx = armTrack.keyframes.findIndex((k) => Math.abs(k.time - 0.237) < 1e-4)
    expect(outIdx).toBeGreaterThan(0)
    // 所有相邻帧（含 0.220s -> 0.237s 右边界）任意轴不得出现 > 180° 瞬翻
    for (let i = 1; i < armTrack.keyframes.length; i++) {
      const prev = armTrack.keyframes[i - 1]!.dataPoints[0]!.pre as Vec3
      const cur = armTrack.keyframes[i]!.dataPoints[0]!.pre as Vec3
      for (let ax = 0; ax < 3; ax++) {
        expect(Number.isFinite(cur[ax])).toBe(true)
        expect(Math.abs(cur[ax]! - prev[ax]!)).toBeLessThanOrEqual(180.01)
      }
    }
  })

  it('preserves off-grid burst peak keyframe timestamps in secondary_spring additive mode', () => {
    const doc = makeHierarchyDoc()
    // 爆发峰值在 t=0.120s，20fps 均匀栅格 (0.00, 0.05, 0.10, 0.15, 0.20) 恰好跨过 0.120s
    const burstClip: AnimationClip = {
      ...makeSwingClip(),
      length: 0.3,
      tracks: [
        {
          boneName: 'cape_0',
          channel: 'rotation',
          keyframes: [
            {
              id: 'b0',
              time: 0,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [0, 0, 0] }]
            },
            {
              id: 'b1',
              time: 0.1,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [0, 0, 0] }]
            },
            {
              id: 'b_peak',
              time: 0.12,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [-95, 0, 0] }]
            },
            {
              id: 'b2',
              time: 0.15,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [0, 0, 0] }]
            },
            {
              id: 'b3',
              time: 0.3,
              interpolation: 'linear',
              uniform: false,
              dataPoints: [{ pre: [0, 0, 0] }]
            }
          ]
        }
      ]
    }
    const sim = simulateSecondarySpringChain({
      doc,
      clip: burstClip,
      chain: {
        id: 'burst_additive',
        rootBoneName: 'pelvis',
        boneNames: ['cape_0'],
        stiffness: 1.0,
        damping: 0.9,
        gravityScale: 0,
        windVec: [0, 0, 0],
        dragFactor: 0.1,
        maxAngleDeg: 15
      },
      fps: 20,
      ignoreChainRotationTracks: false
    })
    const peakFrame = sim.frames.find((f) => Math.abs(f.time - 0.12) < 1e-4)
    expect(peakFrame).toBeDefined()
    expect(peakFrame!.bones[0]!.rotationDeg[0]).toBeLessThan(-75)
  })
})
