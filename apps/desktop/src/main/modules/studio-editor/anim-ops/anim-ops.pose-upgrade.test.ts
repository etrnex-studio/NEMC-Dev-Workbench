/** 主进程 3 段柔弯、lockedBones 双层拦截、LCA 骨盆位移、set_rig_meta 与 pose_ik_batch 专项单测。 */
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createJsonUiEngineHost } from '@etrnex-studio/jsonui-engine'
import {
  createEmptyCubeFaces,
  createEmptySceneDocument,
  evaluateClipPose,
  inferRigPhysicsMeta,
  solveSceneForwardKinematics,
  type AnimationClip,
  type BoneGroupNode,
  type CubeNode,
  type Keyframe,
  type SceneDocument,
  type SceneNode,
  type Vec3
} from '@workbench/mc-model-anim-engine'
import { isOk, ok } from '@workbench/shared'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FileWatcherPort } from '../../../infra/file-watcher'
import type { EditorWindowsPort, StudioEditorDeps } from '../studio-editor.ports'
import { createSessionRegistry, type EditorRuntimeContext, type EditorSession } from '../sessions'
import { createWindowRegistry } from '../windows'
import { animInspectOp, collectResetBones } from './anim-ops.inspect'
import { solvePoseIkAndCommit } from './anim-ops.pose'
import { animPoseIkBatchOp, solvePoseIkBatchToClip } from './anim-ops.pose-batch'
import { animRigConfigOp } from './anim-ops.rig'

interface BoneSpec {
  readonly name: string
  readonly parent?: string | null
  readonly origin: Vec3
  readonly withCube?: boolean
}

const dirs: string[] = []
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true })
})

function makeFlexDoc(): SceneDocument {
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
  const base = createEmptySceneDocument({ formatId: 'bedrock_entity', name: 'flex_rig' })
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

function makeClip(
  name = 'animation.flex.idle',
  tracks: AnimationClip['tracks'] = []
): AnimationClip {
  return {
    id: `clip_${name}`,
    name,
    length: 1.0,
    loop: 'loop',
    override: false,
    snapping: 24,
    tracks,
    effects: []
  }
}

function makeKf(id: string, time: number, value: Vec3): Keyframe {
  return { id, time, interpolation: 'linear', uniform: false, dataPoints: [{ pre: value }] }
}

function makeSessionFixture() {
  const dir = mkdtempSync(join(tmpdir(), 'nw-pose-upg-'))
  dirs.push(dir)
  const rp = join(dir, 'resource_pack')
  mkdirSync(join(rp, 'models', 'entity'), { recursive: true })
  mkdirSync(join(rp, 'animations'), { recursive: true })
  const modelFile = join(rp, 'models', 'entity', 'flex.geo.json')
  writeFileSync(
    modelFile,
    JSON.stringify(
      {
        format_version: '1.12.0',
        'minecraft:geometry': [
          {
            description: { identifier: 'geometry.flex', texture_width: 64, texture_height: 64 },
            bones: [
              { name: 'root', pivot: [0, 0, 0] },
              {
                name: 'waist',
                parent: 'root',
                pivot: [0, 12, 0],
                cubes: [{ origin: [-4, 12, -2], size: [8, 4, 4], uv: [0, 0] }]
              },
              { name: 'body', parent: 'waist', pivot: [0, 12, 0] },
              {
                name: 'torsoMid',
                parent: 'body',
                pivot: [0, 16, 0],
                cubes: [{ origin: [-4, 16, -2], size: [8, 4, 4], uv: [0, 0] }]
              },
              {
                name: 'torsoUpper',
                parent: 'torsoMid',
                pivot: [0, 20, 0],
                cubes: [{ origin: [-4, 20, -2], size: [8, 4, 4], uv: [0, 0] }]
              },
              {
                name: 'head',
                parent: 'torsoUpper',
                pivot: [0, 24, 0],
                cubes: [{ origin: [-4, 24, -4], size: [8, 8, 8], uv: [0, 0] }]
              },
              {
                name: 'leftArm',
                parent: 'torsoUpper',
                pivot: [5, 22, 0],
                cubes: [{ origin: [3, 17, -2], size: [4, 5, 4], uv: [0, 0] }]
              },
              {
                name: 'leftElbow',
                parent: 'leftArm',
                pivot: [5, 17, 0],
                cubes: [{ origin: [3, 15, -2], size: [4, 2, 4], uv: [0, 0] }]
              },
              {
                name: 'leftForearm',
                parent: 'leftElbow',
                pivot: [5, 15, 0],
                cubes: [{ origin: [3, 10, -2], size: [4, 5, 4], uv: [0, 0] }]
              },
              { name: 'leftHand', parent: 'leftForearm', pivot: [5, 10, 0] },
              {
                name: 'rightArm',
                parent: 'torsoUpper',
                pivot: [-5, 22, 0],
                cubes: [{ origin: [-7, 17, -2], size: [4, 5, 4], uv: [0, 0] }]
              },
              {
                name: 'rightElbow',
                parent: 'rightArm',
                pivot: [-5, 17, 0],
                cubes: [{ origin: [-7, 15, -2], size: [4, 2, 4], uv: [0, 0] }]
              },
              {
                name: 'rightForearm',
                parent: 'rightElbow',
                pivot: [-5, 15, 0],
                cubes: [{ origin: [-7, 10, -2], size: [4, 5, 4], uv: [0, 0] }]
              },
              { name: 'rightHand', parent: 'rightForearm', pivot: [-5, 10, 0] },
              {
                name: 'leftLeg',
                parent: 'root',
                pivot: [-2, 12, 0],
                cubes: [{ origin: [-4, 7, -2], size: [4, 5, 4], uv: [0, 0] }]
              },
              {
                name: 'leftKnee',
                parent: 'leftLeg',
                pivot: [-2, 7, 0],
                cubes: [{ origin: [-4, 5, -2], size: [4, 2, 4], uv: [0, 0] }]
              },
              {
                name: 'leftShin',
                parent: 'leftKnee',
                pivot: [-2, 5, 0],
                cubes: [{ origin: [-4, 0, -2], size: [4, 5, 4], uv: [0, 0] }]
              },
              { name: 'leftFoot', parent: 'leftShin', pivot: [-2, 0, 0] },
              {
                name: 'rightLeg',
                parent: 'root',
                pivot: [2, 12, 0],
                cubes: [{ origin: [0, 7, -2], size: [4, 5, 4], uv: [0, 0] }]
              },
              {
                name: 'rightKnee',
                parent: 'rightLeg',
                pivot: [2, 7, 0],
                cubes: [{ origin: [0, 5, -2], size: [4, 2, 4], uv: [0, 0] }]
              },
              {
                name: 'rightShin',
                parent: 'rightKnee',
                pivot: [2, 5, 0],
                cubes: [{ origin: [0, 0, -2], size: [4, 5, 4], uv: [0, 0] }]
              },
              { name: 'rightFoot', parent: 'rightShin', pivot: [2, 0, 0] }
            ]
          }
        ]
      },
      null,
      2
    )
  )
  const animFile = join(rp, 'animations', 'flex.animation.json')
  writeFileSync(
    animFile,
    JSON.stringify(
      {
        format_version: '1.8.0',
        animations: {
          'animation.flex.attack': {
            animation_length: 1.0,
            loop: false,
            bones: {
              head: { rotation: { '0.0': [0, 15, 0], '1.0': [0, 15, 0] } }
            }
          }
        }
      },
      null,
      2
    )
  )
  const watcher: FileWatcherPort = {
    watchDir: () => () => undefined,
    markSelfWrite: () => undefined,
    dispose: () => undefined
  }
  const windowsPort: EditorWindowsPort = {
    open: () => undefined,
    focus: () => true,
    close: () => undefined,
    send: () => undefined,
    onClosed: () => () => undefined,
    setDirtyChecker: () => undefined,
    closeAll: () => undefined
  }
  const host = createJsonUiEngineHost()
  const deps: StudioEditorDeps = {
    windows: windowsPort,
    worker: {
      renderScene: async (opts) => host.renderScene(opts),
      invalidatePack: async (root) => host.invalidatePack(root),
      dispose: () => undefined
    },
    watcher,
    projectOf: async () =>
      ok({
        id: 'proj_1',
        name: 'FlexProj',
        dir,
        packs: [
          { kind: 'resource' as const, path: rp, name: 'RP' },
          { kind: 'behavior' as const, path: join(dir, 'bp'), name: 'BP' }
        ]
      }),
    currentDevPackPath: async () => null,
    openPath: async () => undefined,
    revealPath: () => undefined,
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }
  }
  const ctx: EditorRuntimeContext = {
    deps,
    windows: createWindowRegistry(),
    sessions: createSessionRegistry(),
    unwatchByProject: new Map(),
    assetsCache: new Map(),
    controlRenderCache: new Map()
  }
  return { dir, modelFile, animFile, ctx }
}

describe('主进程 3 段柔弯、lockedBones、LCA pelvis、set_rig_meta 与 pose_ik_batch', () => {
  it('3 段柔弯端到端求解误差 < 0.05px，过渡骨纯 X 轴且 resetLocal / mirror 完整覆盖过渡骨', () => {
    const doc = makeFlexDoc()
    const meta = inferRigPhysicsMeta(doc)
    const target: Vec3 = [-5, 16, -7.5]

    const solved = solvePoseIkAndCommit({
      doc,
      clip: makeClip(),
      rigMeta: meta,
      input: {
        tabId: 't1',
        timeSec: 0.25,
        limbs: [{ chain: 'arm_l', targetWorld: target }]
      }
    })

    const poses = evaluateClipPose(solved.clip, 0.25, { doc })
    const elbowRot = poses.get('leftElbow')?.rotationDeg ?? [0, 0, 0]
    expect(Math.abs(elbowRot[0])).toBeGreaterThan(5)
    expect(Math.abs(elbowRot[1])).toBeLessThan(1e-4)
    expect(Math.abs(elbowRot[2])).toBeLessThan(1e-4)

    const fk = solveSceneForwardKinematics(doc, { poses })
    const handPos = fk.get('bone:leftHand')!.worldPos
    expect(
      Math.hypot(handPos[0] - target[0], handPos[1] - target[1], handPos[2] - target[2])
    ).toBeLessThan(0.05)

    // mirror left_to_right 同步镜像 leftElbow -> rightElbow
    const mirrored = solvePoseIkAndCommit({
      doc,
      clip: solved.clip,
      rigMeta: meta,
      input: { tabId: 't1', timeSec: 0.25, mirror: 'left_to_right' }
    })
    const mPoses = evaluateClipPose(mirrored.clip, 0.25, { doc })
    expect(mPoses.get('rightElbow')?.rotationDeg?.[0]).toBeCloseTo(elbowRot[0], 2)

    // collectResetBones 按范围覆盖肘/膝过渡骨
    expect(collectResetBones(doc, meta, 'upper_body').has('leftElbow')).toBe(true)
    expect(collectResetBones(doc, meta, 'upper_body').has('leftKnee')).toBe(false)
    expect(collectResetBones(doc, meta, 'lower_body').has('leftKnee')).toBe(true)
    expect(collectResetBones(doc, meta, 'limbs').has('leftElbow')).toBe(true)
    expect(collectResetBones(doc, meta, 'limbs').has('rightKnee')).toBe(true)
  })

  it('LCA pelvis.targetWorld / positionOffset 精确转写到 root，上下身不脱节', () => {
    const doc = makeFlexDoc()
    const meta = inferRigPhysicsMeta(doc)
    const out = solvePoseIkAndCommit({
      doc,
      clip: makeClip(),
      rigMeta: meta,
      input: {
        tabId: 't1',
        timeSec: 0.2,
        pelvis: { targetWorld: [1, 9, -2], positionOffset: [0, -1, 0] }
      }
    })
    expect(out.solvedBones).toContain('root')
    const poses = evaluateClipPose(out.clip, 0.2, { doc })
    const fk = solveSceneForwardKinematics(doc, { poses })
    // waist 初始在 [0,12,0]，targetWorld [1,9,-2] + offset [0,-1,0] -> 最终 [1,8,-2]
    expect(fk.get('bone:waist')!.worldPos[0]).toBeCloseTo(1, 3)
    expect(fk.get('bone:waist')!.worldPos[1]).toBeCloseTo(8, 3)
    expect(fk.get('bone:waist')!.worldPos[2]).toBeCloseTo(-2, 3)
    // 左大腿同步下移 -4px，与腰部保持零脱节（原始 Y 差均为 0）
    expect(fk.get('bone:leftLeg')!.worldPos[1]).toBeCloseTo(8, 3)
    expect(fk.get('bone:leftLeg')!.worldPos[0]).toBeCloseTo(-1, 3)
  })

  it('lockedBones 双层硬拦截且支持单次调用覆盖语义（含 [] 临时全解锁）', () => {
    const doc = makeFlexDoc()
    const meta = { ...inferRigPhysicsMeta(doc), lockedBones: ['body', 'leftArm', 'leftElbow'] }
    const baseClip = makeClip('clip', [
      { boneName: 'body', channel: 'rotation', keyframes: [makeKf('k1', 0, [5, 0, 0])] },
      { boneName: 'leftArm', channel: 'rotation', keyframes: [makeKf('k2', 0, [10, 0, 0])] }
    ])

    const lockedOut = solvePoseIkAndCommit({
      doc,
      clip: baseClip,
      rigMeta: meta,
      input: {
        tabId: 't1',
        timeSec: 0.2,
        resetLocal: 'all',
        limbs: [{ chain: 'arm_l', targetWorld: [-5, 16, -7] }]
      }
    })
    expect(lockedOut.effectiveLockedBones).toEqual(['body', 'leftArm', 'leftElbow'])
    expect(lockedOut.solvedBones).not.toContain('body')
    expect(lockedOut.solvedBones).not.toContain('leftArm')
    expect(lockedOut.solvedBones).not.toContain('leftElbow')

    // 单次传 lockedBones: [] 临时全解锁
    const unlockedOut = solvePoseIkAndCommit({
      doc,
      clip: baseClip,
      rigMeta: meta,
      input: {
        tabId: 't1',
        timeSec: 0.2,
        lockedBones: [],
        limbs: [{ chain: 'arm_l', targetWorld: [-5, 16, -7] }]
      }
    })
    expect(unlockedOut.effectiveLockedBones).toEqual([])
    expect(unlockedOut.solvedBones).toContain('leftArm')
    expect(unlockedOut.solvedBones).toContain('leftElbow')
  })

  it('solvePoseIkBatchToClip 按 timeSec 排序、初态隔离、自动欧拉解缠并支持 decimate 仅合并变动通道', () => {
    const doc = makeFlexDoc()
    const meta = inferRigPhysicsMeta(doc)
    // 预置 head 轨道在 t=0..1 之间有 0° -> 30° 线性变化；批次中仅求解左臂，不修改 head
    const baseClip = makeClip('batch_clip', [
      {
        boneName: 'head',
        channel: 'rotation',
        keyframes: [makeKf('h0', 0, [0, 0, 0]), makeKf('h1', 1, [0, 30, 0])]
      },
      {
        boneName: 'leftArm',
        channel: 'rotation',
        keyframes: [makeKf('a0', 0, [0, 175, 0]), makeKf('a2', 1.5, [0, 0, 0])]
      }
    ])

    // 乱序传入 9 帧线性抬手轨迹，开启 decimate
    const frames = [0.8, 0.1, 0.5, 0.2, 0.7, 0.3, 0.6, 0.4, 0.9].map((t) => ({
      timeSec: t,
      limbs: [{ chain: 'arm_l' as const, targetWorld: [-5, 12 + t * 8, -5] as const }]
    }))
    const batch = solvePoseIkBatchToClip({
      doc,
      clip: baseClip,
      rigMeta: meta,
      input: {
        tabId: 't1',
        frames,
        decimate: true,
        rotToleranceDeg: 2.0
      }
    })

    expect(batch.frameCount).toBe(9)
    expect(batch.timeRangeSec).toEqual([0.1, 0.9])
    expect(batch.decimated).toBe(true)
    // 未变动骨骼 head 原轨完好无损
    const headTrack = batch.clip.tracks.find((t) => t.boneName === 'head')!
    expect(headTrack.keyframes).toHaveLength(2)
    // 区间外 t=0 与 t=1.5 关键帧被保留
    const armTrack = batch.clip.tracks.find(
      (t) => t.boneName === 'leftArm' && t.channel === 'rotation'
    )!
    expect(armTrack.keyframes.some((k) => Math.abs(k.time - 0) < 1e-4)).toBe(true)
    expect(armTrack.keyframes.some((k) => Math.abs(k.time - 1.5) < 1e-4)).toBe(true)
    // RDP 抽稀后中间帧数少于原始 9+2=11 帧，且相邻帧无 ±180° 欧拉跳变
    expect(armTrack.keyframes.length).toBeLessThan(11)
    for (let i = 1; i < armTrack.keyframes.length; i++) {
      const prev = armTrack.keyframes[i - 1]!.dataPoints[0]!.pre as Vec3
      const cur = armTrack.keyframes[i]!.dataPoints[0]!.pre as Vec3
      for (let ax = 0; ax < 3; ax++) {
        expect(Math.abs((cur[ax] ?? 0) - (prev[ax] ?? 0))).toBeLessThan(185)
      }
    }
  })

  it('solvePoseIkBatchToClip(decimate: true) 保留未变动中间帧与间隙内的原有非共线峰值关键帧', () => {
    const doc = makeFlexDoc()
    const meta = inferRigPhysicsMeta(doc)
    // 原 clip 在 t=0.5 处有左臂 -90° 峰值关键帧
    const baseClip = makeClip('peak_preserve_clip', [
      {
        boneName: 'leftArm',
        channel: 'rotation',
        keyframes: [
          makeKf('a0', 0, [0, 0, 0]),
          makeKf('a1', 0.5, [-90, 0, 0]),
          makeKf('a2', 1, [0, 0, 0])
        ]
      }
    ])

    // 场景 A：首尾帧(0.0/1.0)解左臂，中间帧(0.5)仅解右臂不改左臂 -> t=0.5 原 -90° 峰值必须保留
    const batchA = solvePoseIkBatchToClip({
      doc,
      clip: baseClip,
      rigMeta: meta,
      input: {
        tabId: 't1',
        decimate: true,
        rotToleranceDeg: 1.0,
        frames: [
          { timeSec: 0.0, limbs: [{ chain: 'arm_l', targetWorld: [-5, 16, -6] }] },
          { timeSec: 0.5, limbs: [{ chain: 'arm_r', targetWorld: [5, 16, -6] }] },
          { timeSec: 1.0, limbs: [{ chain: 'arm_l', targetWorld: [-5, 16, -6] }] }
        ]
      }
    })
    const evalMidA = evaluateClipPose(batchA.clip, 0.5, { doc }).get('leftArm')?.rotationDeg
    expect(evalMidA?.[0]).toBeCloseTo(-90, 1)

    // 场景 B：t=0.5 峰值落在未变动中间帧(0.3)与尾帧(1.0)间隙内，同样不得被静默擦除
    const batchB = solvePoseIkBatchToClip({
      doc,
      clip: baseClip,
      rigMeta: meta,
      input: {
        tabId: 't1',
        decimate: true,
        rotToleranceDeg: 1.0,
        frames: [
          { timeSec: 0.0, limbs: [{ chain: 'arm_l', targetWorld: [-5, 16, -6] }] },
          { timeSec: 0.3, limbs: [{ chain: 'arm_r', targetWorld: [5, 16, -6] }] },
          { timeSec: 1.0, limbs: [{ chain: 'arm_l', targetWorld: [-5, 16, -6] }] }
        ]
      }
    })
    const evalMidB = evaluateClipPose(batchB.clip, 0.5, { doc }).get('leftArm')?.rotationDeg
    expect(evalMidB?.[0]).toBeCloseTo(-90, 1)
  })

  it('animRigConfigOp(set_rig_meta)、animInspectOp 与 animPoseIkBatchOp 端到端会话集成通过', async () => {
    const { dir, modelFile, animFile, ctx } = makeSessionFixture()
    const modelText = readFileSync(modelFile, 'utf-8')
    const animText = readFileSync(animFile, 'utf-8')
    const session: EditorSession = ctx.sessions.openOrGet({
      kind: 'model_anim',
      projectId: 'proj_1',
      projectName: 'FlexProj',
      packRoot: join(dir, 'resource_pack'),
      filePath: modelFile,
      relativePath: 'resource_pack/models/entity/flex.geo.json',
      text: modelText
    })
    session.mountedAnim = {
      filePath: animFile,
      relativePath: 'resource_pack/animations/flex.animation.json',
      savedText: animText,
      currentText: animText
    }

    // 1. set_rig_meta 更新 lockedBones / flexSplitOverrides / spineWeights
    const patchRes = await animRigConfigOp(ctx, session, {
      tabId: session.tabId,
      target: 'draft',
      action: 'set_rig_meta',
      rigPatch: {
        lockedBones: ['BODY'],
        flexSplitOverrides: [{ chainId: 'arm_l', weights: [0.3, 0.7] }],
        spineWeights: [0.2, 0.4, 0.4]
      }
    })
    expect(isOk(patchRes)).toBe(true)

    // 2. animInspectOp 回传 lockedBones / spineChain / spineWeights / ikChains
    const inspectRes = await animInspectOp(ctx, session, {
      tabId: session.tabId,
      target: 'draft'
    })
    expect(isOk(inspectRes)).toBe(true)
    if (isOk(inspectRes)) {
      expect(inspectRes.value.lockedBones).toEqual(['body'])
      expect(inspectRes.value.spineChain).toEqual(['waist', 'torsoMid', 'torsoUpper'])
      expect(inspectRes.value.spineWeights).toEqual([0.2, 0.4, 0.4])
      const leftArm = inspectRes.value.ikChains?.find((c) => c['id'] === 'left_arm')
      expect(leftArm?.['flexSplitBone']).toBe('leftElbow')
      expect(leftArm?.['flexSplitWeights']).toEqual([0.3, 0.7])
    }

    // 3. animPoseIkBatchOp 校验边界并提交至草稿
    const emptyRes = await animPoseIkBatchOp(ctx, session, {
      tabId: session.tabId,
      frames: []
    })
    expect(isOk(emptyRes)).toBe(false)

    const batchRes = await animPoseIkBatchOp(ctx, session, {
      tabId: session.tabId,
      target: 'draft',
      frames: [
        { timeSec: 0.4, limbs: [{ chain: 'arm_l', targetWorld: [-5, 16, -7] }] },
        { timeSec: 0.1, limbs: [{ chain: 'arm_l', targetWorld: [-5, 14, -5] }] }
      ]
    })
    expect(isOk(batchRes)).toBe(true)
    if (isOk(batchRes)) {
      expect(batchRes.value.frameCount).toBe(2)
      expect(batchRes.value.timeRangeSec).toEqual([0.1, 0.4])
      expect(batchRes.value.effectiveLockedBones).toEqual(['body'])
      expect(batchRes.value.solvedBones).toContain('leftElbow')
      const afterInspect = await animInspectOp(ctx, session, {
        tabId: session.tabId,
        target: 'draft',
        includeTracks: true
      })
      expect(isOk(afterInspect)).toBe(true)
      if (isOk(afterInspect)) {
        const tracks = (afterInspect.value.clips[0]?.['tracks'] ?? []) as readonly {
          readonly boneName: string
        }[]
        expect(tracks.some((t) => t.boneName === 'leftElbow')).toBe(true)
      }
    }
  })

  it('solvePoseIkBatchToClip 与右邻外部关键帧自动相位衔接，且 jointLimit 在归一化后解卷绕前钳位', () => {
    const doc = makeFlexDoc()
    const meta = inferRigPhysicsMeta(doc)
    // 仅区间右侧 0.237s 存在原有关键帧 [-38, 28, -46]，批量求解 0..0.22s
    const baseClip = makeClip('batch_boundary_clip', [
      {
        boneName: 'leftArm',
        channel: 'rotation',
        keyframes: [makeKf('a_out', 0.237, [-38, 28, -46])]
      }
    ])
    const batch = solvePoseIkBatchToClip({
      doc,
      clip: baseClip,
      rigMeta: meta,
      input: {
        tabId: 't1',
        decimate: false,
        frames: [
          { timeSec: 0.0, limbs: [{ chain: 'arm_l', targetWorld: [-5, 16, -7] }] },
          { timeSec: 0.11, limbs: [{ chain: 'arm_l', targetWorld: [-2, 18, -7] }] },
          { timeSec: 0.22, limbs: [{ chain: 'arm_l', targetWorld: [-4, 15, -6] }] }
        ]
      }
    })
    const armTrack = batch.clip.tracks.find(
      (t) => t.boneName === 'leftArm' && t.channel === 'rotation'
    )!
    for (let i = 1; i < armTrack.keyframes.length; i++) {
      const prev = armTrack.keyframes[i - 1]!.dataPoints[0]!.pre as Vec3
      const cur = armTrack.keyframes[i]!.dataPoints[0]!.pre as Vec3
      for (let ax = 0; ax < 3; ax++) {
        expect(Math.abs((cur[ax] ?? 0) - (prev[ax] ?? 0))).toBeLessThanOrEqual(180.01)
      }
    }
  })
})
