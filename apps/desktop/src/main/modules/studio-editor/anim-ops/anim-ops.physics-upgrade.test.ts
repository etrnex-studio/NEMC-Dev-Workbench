/** 主进程物理用例专项单测：ik_follow 区间附着烘焙与 secondary_spring 刚体隔离/叠加/调参。 */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createJsonUiEngineHost } from '@etrnex-studio/jsonui-engine'
import {
  decodeBedrockAnimation,
  decodeBedrockGeo,
  evaluateClipPose,
  mat4TransformPoint,
  solveSceneForwardKinematics,
  type Vec3
} from '@workbench/mc-model-anim-engine'
import { isOk, ok } from '@workbench/shared'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FileWatcherPort } from '../../../infra/file-watcher'
import type { EditorWindowsPort } from '../studio-editor.ports'
import { createStudioEditorService } from '../studio-editor.service'

const tempDirs: string[] = []
function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}
afterEach(() => {
  while (tempDirs.length > 0) rmSync(tempDirs.pop()!, { recursive: true, force: true })
})

function makeGeoText(): string {
  return JSON.stringify(
    {
      format_version: '1.12.0',
      'minecraft:geometry': [
        {
          description: { identifier: 'geometry.hero', texture_width: 64, texture_height: 64 },
          bones: [
            { name: 'root', pivot: [0, 0, 0] },
            {
              name: 'body',
              parent: 'root',
              pivot: [0, 12, 0],
              cubes: [{ origin: [-4, 12, -2], size: [8, 12, 4], uv: [16, 16] }]
            },
            {
              name: 'rightArm',
              parent: 'body',
              pivot: [-5, 22, 0],
              cubes: [{ origin: [-7, 16, -2], size: [4, 6, 4], uv: [40, 16] }]
            },
            {
              name: 'rightForearm',
              parent: 'rightArm',
              pivot: [-5, 16, 0],
              cubes: [{ origin: [-7, 10, -2], size: [4, 6, 4], uv: [40, 22] }]
            },
            {
              name: 'weapon',
              parent: 'rightForearm',
              pivot: [-5, 11, -3],
              cubes: [{ origin: [-6, 10, -10], size: [2, 2, 10], uv: [0, 0] }]
            },
            {
              name: 'weaponGuard',
              parent: 'weapon',
              pivot: [-5, 11, -4],
              cubes: [{ origin: [-7, 9, -5], size: [4, 4, 2], uv: [0, 12] }]
            },
            { name: 'weaponTip', parent: 'weapon', pivot: [-5, 11, -12] },
            {
              name: 'leftArm',
              parent: 'body',
              pivot: [5, 22, 0],
              cubes: [{ origin: [3, 16, -2], size: [4, 6, 4], uv: [40, 16] }]
            },
            {
              name: 'leftForearm',
              parent: 'leftArm',
              pivot: [5, 16, 0],
              cubes: [{ origin: [3, 10, -2], size: [4, 6, 4], uv: [40, 22] }]
            },
            {
              name: 'leftHand',
              parent: 'leftForearm',
              pivot: [5, 11, 0],
              cubes: [{ origin: [4, 10, -1], size: [2, 2, 2], uv: [40, 28] }]
            },
            {
              name: 'cape',
              parent: 'body',
              pivot: [0, 22, 2],
              cubes: [{ origin: [-3, 16, 1.5], size: [6, 6, 1], uv: [0, 0] }]
            },
            {
              name: 'cape_lower',
              parent: 'cape',
              pivot: [0, 16, 2],
              cubes: [{ origin: [-3, 10, 1.5], size: [6, 6, 1], uv: [0, 6] }]
            },
            {
              name: 'cape_side',
              parent: 'cape',
              pivot: [3, 16, 2],
              cubes: [{ origin: [2, 10, 1.5], size: [2, 6, 1], uv: [6, 6] }]
            },
            { name: 'capeTip', parent: 'cape_lower', pivot: [0, 10, 2] }
          ]
        }
      ]
    },
    null,
    2
  )
}

function makeFixture() {
  const dir = makeTempDir('nw-phys-up-')
  const rp = join(dir, 'resource_pack')
  const bp = join(dir, 'behavior_pack')
  mkdirSync(join(rp, 'models', 'entity'), { recursive: true })
  mkdirSync(join(rp, 'animations'), { recursive: true })
  mkdirSync(bp, { recursive: true })

  const geoText = makeGeoText()
  const modelFile = join(rp, 'models', 'entity', 'hero.geo.json')
  writeFileSync(modelFile, geoText, 'utf8')

  const animFile = join(rp, 'animations', 'hero.animation.json')
  writeFileSync(
    animFile,
    JSON.stringify(
      {
        format_version: '1.8.0',
        animations: {
          'animation.hero.slash': {
            animation_length: 1.0,
            loop: false,
            bones: {
              rightArm: {
                rotation: {
                  '0.0': [30, 15, 0],
                  '0.5': [55, -15, 0],
                  '1.0': [25, 5, 0]
                }
              },
              cape: {
                rotation: {
                  '0.0': [20, 0, 0],
                  '1.0': [20, 0, 0]
                }
              }
            }
          }
        }
      },
      null,
      2
    ),
    'utf8'
  )

  const host = createJsonUiEngineHost()
  const windows: EditorWindowsPort = {
    open: () => undefined,
    focus: () => true,
    close: () => undefined,
    send: () => true,
    onClosed: () => () => undefined,
    setDirtyChecker: () => undefined,
    closeAll: () => undefined
  }
  const watcher: FileWatcherPort = {
    watchDir: () => () => undefined,
    markSelfWrite: () => undefined,
    dispose: () => undefined
  }
  const service = createStudioEditorService({
    windows,
    worker: {
      renderScene: vi.fn(async (opts: Parameters<typeof host.renderScene>[0]) =>
        host.renderScene(opts)
      ),
      invalidatePack: async (root) => host.invalidatePack(root),
      dispose: () => undefined
    },
    watcher,
    projectOf: async () =>
      ok({
        id: 'proj_phys',
        name: 'PhysProj',
        dir,
        packs: [
          { kind: 'resource' as const, path: rp, name: 'RP' },
          { kind: 'behavior' as const, path: bp, name: 'BP' }
        ]
      }),
    currentDevPackPath: async () => null,
    openPath: async () => undefined,
    revealPath: () => undefined,
    logger: {
      debug: () => undefined,
      info: () => undefined,
      warn: () => undefined,
      error: () => undefined
    }
  })
  return { service, modelFile, animFile, geoText }
}

describe('animSimulatePhysicsOp upgrades (ik_follow & secondary_spring)', () => {
  it('bakes ik_follow without boneName, supports spaceReferenceBone fallback, echoes effectiveLockedBones, and guards cycles', async () => {
    const fx = makeFixture()
    const ops = fx.service.modelAnimAgentOps!
    const opened = await ops.animOpen({
      projectId: 'proj_phys',
      filePath: fx.modelFile,
      animationPath: fx.animFile
    })
    expect(isOk(opened)).toBe(true)
    if (!isOk(opened)) return
    const tabId = opened.value.tabId

    // 1. 缺 chain / referenceBone 校验拦截
    const missingRef = await ops.animSimulatePhysics({ tabId, mode: 'ik_follow', chain: 'arm_l' })
    expect(isOk(missingRef)).toBe(false)

    // 2. 循环依赖拦截（目标链内骨 & lockTorso=false 下胸腔子树）
    const cycleInChain = await ops.animSimulatePhysics({
      tabId,
      mode: 'ik_follow',
      chain: 'arm_l',
      referenceBone: 'leftHand',
      startTimeSec: 0,
      endTimeSec: 1
    })
    expect(isOk(cycleInChain)).toBe(false)
    const cycleTorso = await ops.animSimulatePhysics({
      tabId,
      mode: 'ik_follow',
      chain: 'arm_l',
      referenceBone: 'weapon',
      startTimeSec: 0,
      endTimeSec: 1,
      lockTorso: false
    })
    expect(isOk(cycleTorso)).toBe(false)

    // 3. 正常挥斩附着烘焙（支持 spaceReferenceBone 回退，仅写 rotation 轨，误差 < 0.1px）
    const doc = decodeBedrockGeo(fx.geoText).document
    const localOffset: Vec3 = [-8, 3, -1]
    const followRes = await ops.animSimulatePhysics({
      tabId,
      target: 'draft',
      mode: 'ik_follow',
      chain: 'arm_l',
      spaceReferenceBone: 'weapon',
      localOffset,
      startTimeSec: 0,
      endTimeSec: 1,
      sampleFps: 30,
      rotToleranceDeg: 0.15,
      lockedBones: []
    })
    expect(isOk(followRes)).toBe(true)
    if (!isOk(followRes)) return
    expect(followRes.value.effectiveLockedBones).toEqual([])
    const preview = await ops.animDraftPreview(tabId)
    expect(isOk(preview)).toBe(true)
    if (!isOk(preview) || !preview.value.draftAnimText) return
    const clip = decodeBedrockAnimation(preview.value.draftAnimText).animations[0]!
    expect(clip.tracks.some((t) => t.boneName === 'leftArm' && t.channel === 'position')).toBe(
      false
    )
    expect(clip.tracks.some((t) => t.boneName === 'leftForearm' && t.channel === 'position')).toBe(
      false
    )
    for (const t of [0, 0.25, 0.5, 0.75, 1.0]) {
      const fk = solveSceneForwardKinematics(doc, { poses: evaluateClipPose(clip, t, { doc }) })
      const wp = [...fk.values()].find((e) => e.boneName === 'weapon')!
      const lh = [...fk.values()].find((e) => e.boneName === 'leftHand')!
      const tgt = mat4TransformPoint(wp.worldMat, localOffset)
      expect(
        Math.hypot(lh.worldPos[0] - tgt[0], lh.worldPos[1] - tgt[1], lh.worldPos[2] - tgt[2])
      ).toBeLessThan(0.1)
    }

    // 4. lockedBones 覆盖语义并回显 effectiveLockedBones
    await ops.animDraftDiscard({ tabId })
    const lockedRes = await ops.animSimulatePhysics({
      tabId,
      target: 'draft',
      mode: 'ik_follow',
      chain: 'arm_l',
      referenceBone: 'weapon',
      localOffset,
      startTimeSec: 0,
      endTimeSec: 0.5,
      lockedBones: ['leftArm']
    })
    expect(isOk(lockedRes)).toBe(true)
    if (!isOk(lockedRes)) return
    expect(lockedRes.value.effectiveLockedBones).toEqual(['leftArm'])
    const lockedPreview = await ops.animDraftPreview(tabId)
    if (isOk(lockedPreview) && lockedPreview.value.draftAnimText) {
      const lockedClip = decodeBedrockAnimation(lockedPreview.value.draftAnimText).animations[0]!
      expect(lockedClip.tracks.some((t) => t.boneName === 'leftArm')).toBe(false)
    }
  })

  it('applies rigid maxDepth=1 default, excludeBones, 0-cube anchor skip, additive default, physics overrides, and range merge in secondary_spring', async () => {
    const fx = makeFixture()
    const ops = fx.service.modelAnimAgentOps!
    const opened = await ops.animOpen({
      projectId: 'proj_phys',
      filePath: fx.modelFile,
      animationPath: fx.animFile
    })
    expect(isOk(opened)).toBe(true)
    if (!isOk(opened)) return
    const tabId = opened.value.tabId

    // 1. 默认 maxDepth=1：weapon 作为刚体单摆，绝不给 weaponGuard 或 0-cube weaponTip 写轨道
    const rigid = await ops.animSimulatePhysics({
      tabId,
      target: 'draft',
      mode: 'secondary_spring',
      boneName: 'weapon',
      stiffness: 0.55,
      damping: 0.4,
      mass: 2.0,
      maxAngleDeg: 35,
      gravityScale: 0.8,
      windVec: [0, 0, 200],
      dragFactor: 0.25
    })
    expect(isOk(rigid)).toBe(true)
    const p1 = await ops.animDraftPreview(tabId)
    if (isOk(p1) && p1.value.draftAnimText) {
      const clip1 = decodeBedrockAnimation(p1.value.draftAnimText).animations[0]!
      expect(clip1.tracks.some((t) => t.boneName === 'weapon')).toBe(true)
      expect(clip1.tracks.some((t) => t.boneName === 'weaponGuard')).toBe(false)
      expect(clip1.tracks.some((t) => t.boneName === 'weaponTip')).toBe(false)
    }

    // 2. maxDepth=3 + excludeBones + 0-cube capeTip 跳过 + 默认 additive=true + 区间合并
    await ops.animDraftDiscard({ tabId })
    const multi = await ops.animSimulatePhysics({
      tabId,
      target: 'draft',
      mode: 'secondary_spring',
      boneName: 'cape',
      maxDepth: 3,
      excludeBones: ['CAPE_SIDE'],
      gravityScale: 0,
      windVec: [0, 0, 0],
      startTimeSec: 0.2,
      endTimeSec: 0.8
    })
    expect(isOk(multi)).toBe(true)
    const p2 = await ops.animDraftPreview(tabId)
    if (isOk(p2) && p2.value.draftAnimText) {
      const clip2 = decodeBedrockAnimation(p2.value.draftAnimText).animations[0]!
      expect(clip2.tracks.some((t) => t.boneName === 'cape')).toBe(true)
      expect(clip2.tracks.some((t) => t.boneName === 'cape_lower')).toBe(true)
      expect(clip2.tracks.some((t) => t.boneName === 'cape_side')).toBe(false)
      expect(clip2.tracks.some((t) => t.boneName === 'capeTip')).toBe(false)
      const capeRot = clip2.tracks.find((t) => t.boneName === 'cape' && t.channel === 'rotation')!
      expect(capeRot.keyframes[0]?.time).toBe(0)
      expect(capeRot.keyframes.at(-1)?.time).toBe(1.0)
      const doc = decodeBedrockGeo(fx.geoText).document
      const poseStart = evaluateClipPose(clip2, 0, { doc })
      const poseMid = evaluateClipPose(clip2, 0.5, { doc })
      expect(Math.abs(poseStart.get('cape')?.rotationDeg?.[0] ?? 0)).toBeCloseTo(20, 1)
      expect(poseMid.get('cape')?.rotationDeg?.[0]).toBeCloseTo(
        poseStart.get('cape')?.rotationDeg?.[0] ?? 0,
        1
      )
    }
  })
})
