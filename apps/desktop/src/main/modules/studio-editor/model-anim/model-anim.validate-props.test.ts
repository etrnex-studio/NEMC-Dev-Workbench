/** 只读校验、三选一挂件规格校验与 Contact Sheet/动图导出主进程用例单元测试。 */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isOk, ok } from '@workbench/shared'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { EditorSession } from '../sessions'
import { createSessionRegistry, type EditorRuntimeContext } from '../sessions'
import type { EditorRendererRpcPort, WindowRegistry } from '../studio-editor.ports'
import { animRigConfigOp } from '../anim-ops/anim-ops.rig'
import { handleRigPreviewOrProp } from '../anim-ops/anim-ops.rig-props'
import { animDraftApplyOp, animDraftDiscardOp } from './model-anim.draft'
import { animRenderPreviewClipOp, animRenderSheetOp } from './model-anim.render-rpc'
import { animValidateOp, animValidateSaveOp } from './model-anim.save'
import { ensureModelAnimRuntime } from './model-anim.virtual'

const tempDirs: string[] = []

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) rmSync(dir, { recursive: true, force: true })
  }
})

function makeWorkspaceFixture() {
  const dir = mkdtempSync(join(tmpdir(), 'nw-ma-val-'))
  tempDirs.push(dir)
  const animDir = join(dir, 'resource_pack', 'animations')
  const modelDir = join(dir, 'resource_pack', 'models', 'entity')
  mkdirSync(animDir, { recursive: true })
  mkdirSync(modelDir, { recursive: true })

  const animFile = join(animDir, 'hero.animation.json')
  const baseAnim = JSON.stringify(
    {
      format_version: '1.8.0',
      animations: {
        'animation.hero.slash': {
          animation_length: 1,
          bones: {
            rightArm: { rotation: { '0.0': [0, 0, 0], '1.0': [45, 0, 0] } }
          }
        }
      }
    },
    null,
    2
  )
  writeFileSync(animFile, baseAnim)

  const propFile = join(modelDir, 'custom_blade.geo.json')
  writeFileSync(
    propFile,
    JSON.stringify({
      format_version: '1.12.0',
      'minecraft:geometry': [
        {
          description: { identifier: 'geometry.blade', texture_width: 16, texture_height: 16 },
          bones: [{ name: 'root', pivot: [0, 0, 0] }]
        }
      ]
    })
  )

  return { dir, animFile, propFile, baseAnim }
}

function makeMockContext(projectDir: string, session: EditorSession): EditorRuntimeContext {
  const sessions = createSessionRegistry()
  const regSession = sessions.openOrGet({
    projectId: session.projectId,
    projectName: 'demo',
    packRoot: join(projectDir, 'resource_pack'),
    filePath: session.filePath,
    relativePath: session.relativePath,
    kind: 'model_anim',
    text: session.currentText
  })
  regSession.savedText = session.savedText
  regSession.modelAnimRuntime = session.modelAnimRuntime

  const win = {
    windowId: 'win_1',
    projectId: session.projectId,
    projectName: 'demo',
    tabs: [regSession.tabId],
    activeTabId: regSession.tabId
  }
  const windows = {
    windowOfTab: (tabId: string) => (tabId === regSession.tabId ? win : undefined),
    all: () => [win]
  } as unknown as WindowRegistry

  const ctx = {
    sessions,
    windows,
    assetsCache: new Map(),
    deps: {
      projectOf: async () =>
        ok({
          id: session.projectId,
          name: 'demo',
          dir: projectDir,
          packs: [
            { kind: 'resource' as const, path: join(projectDir, 'resource_pack'), name: 'rp' }
          ]
        }),
      currentDevPackPath: async () => null,
      windows: { send: vi.fn() },
      watcher: { markSelfWrite: vi.fn() },
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }
    }
  } as unknown as EditorRuntimeContext
  return Object.assign(ctx, { __session: regSession })
}

describe('animValidateOp & animValidateSaveOp', () => {
  it('默认 target=auto 校验草稿，输出逐骨缺失/大小写建议、精确 Bezier 烘焙帧数与双层 diff', async () => {
    const { dir, animFile, baseAnim } = makeWorkspaceFixture()
    const seed = {
      projectId: 'proj_1',
      filePath: animFile,
      relativePath: 'resource_pack/animations/hero.animation.json',
      currentText: baseAnim,
      savedText: baseAnim
    } as EditorSession
    const ctx = makeMockContext(dir, seed)
    const session = (ctx as unknown as { __session: EditorSession }).__session
    const rt = ensureModelAnimRuntime(session)
    rt.previewModel = { kind: 'builtin', variant: 'steve' }

    const draftAnim = JSON.stringify(
      {
        format_version: '1.8.0',
        animations: {
          'animation.hero.slash': {
            animation_length: 1,
            bones: {
              rightarm: {
                rotation: {
                  '0.0': {
                    post: [0, 0, 0],
                    lerp_mode: 'bezier',
                    bezier_right_time: [0.3, 0.3, 0.3],
                    bezier_right_value: [60, 0, 0]
                  },
                  '1.0': {
                    post: [90, 0, 0],
                    lerp_mode: 'bezier',
                    bezier_left_time: [-0.3, -0.3, -0.3],
                    bezier_left_value: [-40, 0, 0]
                  }
                }
              },
              ghostSwordBone: {
                rotation: { '0.0': [0, 0, 0], '0.5': [10, 0, 0] }
              }
            }
          }
        }
      },
      null,
      2
    )
    rt.draft = {
      draftId: 'dr_1',
      createdAt: 1000,
      label: 'BezierSlash',
      targetSource: 'session_text',
      mountedFilePath: null,
      baseAnimText: baseAnim,
      draftAnimText: draftAnim,
      baseSidecarJson: null,
      draftSidecarJson: null,
      summary: {
        affectedClips: ['animation.hero.slash'],
        affectedBones: ['rightarm', 'ghostSwordBone'],
        keyframeDelta: 2,
        hasSidecarChanges: false
      }
    }

    const res = await animValidateOp(ctx, session, { tabId: session.tabId })
    expect(isOk(res)).toBe(true)
    if (!isOk(res)) return

    expect(res.value.target).toBe('draft')
    expect(res.value.pendingDraft).toBe(true)
    expect(res.value.readyToSave).toBe(true)
    expect(res.value.missingBonesByClip['animation.hero.slash']).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          boneName: 'rightarm',
          kind: 'case_mismatch',
          suggestedRigBone: 'rightArm'
        }),
        expect.objectContaining({
          boneName: 'ghostSwordBone',
          kind: 'missing'
        })
      ])
    )
    expect(res.value.bedrockBakeEstimate?.hasBezier).toBe(true)
    expect(res.value.bedrockBakeEstimate?.addedKeyframes).toBeGreaterThan(0)
    expect(res.value.issues.some((i) => i.code === 'bedrock_bezier_will_bake_on_save')).toBe(true)
    expect(res.value.pendingDraftDiff?.affectedClips).toContain('animation.hero.slash')
    expect(res.value.unsavedDiskDiff?.affectedClips).toContain('animation.hero.slash')

    const liveRes = await animValidateOp(ctx, session, { tabId: session.tabId, target: 'live' })
    expect(isOk(liveRes)).toBe(true)
    if (isOk(liveRes)) {
      expect(liveRes.value.target).toBe('live')
      expect(liveRes.value.bedrockBakeEstimate?.hasBezier).toBe(false)
      expect(liveRes.value.unsavedDiskDiff).toBeNull()
    }

    const legacyRes = await animValidateSaveOp(ctx, session, {
      tabId: session.tabId,
      includeDraft: true,
      confirmSave: false
    })
    expect(isOk(legacyRes)).toBe(true)
    if (isOk(legacyRes)) {
      expect(legacyRes.value.saved).toBe(false)
      expect(legacyRes.value.bedrockBakeEstimate?.hasBezier).toBe(true)
      expect(legacyRes.value.missingBonesByClip?.['animation.hero.slash']?.length).toBe(2)
    }
  })
})

describe('handleRigPreviewOrProp 挂件来源三选一与 scale 校验', () => {
  it('支持 builtinPreset / primitiveBox / filePath，拒绝多源冲突与越界 scale', async () => {
    const { dir, animFile, propFile, baseAnim } = makeWorkspaceFixture()
    const seed = {
      projectId: 'proj_1',
      filePath: animFile,
      relativePath: 'resource_pack/animations/hero.animation.json',
      currentText: baseAnim,
      savedText: baseAnim
    } as EditorSession
    const ctx = makeMockContext(dir, seed)
    const session = (ctx as unknown as { __session: EditorSession }).__session

    const r1 = await handleRigPreviewOrProp(ctx, session, {
      tabId: session.tabId,
      action: 'attach_prop',
      propSpec: {
        id: 'sword_1',
        builtinPreset: 'mc_chokuto',
        targetBone: 'rightItem',
        scale: [1.5, 1.5, 1.5]
      }
    })
    expect(isOk(r1)).toBe(true)
    expect(ensureModelAnimRuntime(session).attachments[0]).toMatchObject({
      id: 'sword_1',
      sourceKind: 'builtin_preset',
      builtinPreset: 'mc_chokuto',
      scale: [1.5, 1.5, 1.5]
    })

    const r2 = await handleRigPreviewOrProp(ctx, session, {
      tabId: session.tabId,
      action: 'attach_prop',
      propSpec: {
        id: 'box_1',
        primitiveBox: { size: [2, 16, 2], pivotOffset: [0, 1, 0], tipMarker: true },
        targetBone: 'leftItem'
      }
    })
    expect(isOk(r2)).toBe(true)
    expect(ensureModelAnimRuntime(session).attachments).toHaveLength(2)

    const r3 = await handleRigPreviewOrProp(ctx, session, {
      tabId: session.tabId,
      action: 'attach_prop',
      propSpec: { id: 'file_1', filePath: propFile, targetBone: 'rightItem' }
    })
    expect(isOk(r3)).toBe(true)
    expect(ensureModelAnimRuntime(session).attachments).toHaveLength(3)

    const conflict = await handleRigPreviewOrProp(ctx, session, {
      tabId: session.tabId,
      action: 'attach_prop',
      propSpec: {
        filePath: propFile,
        builtinPreset: 'mc_sword',
        targetBone: 'rightItem'
      }
    })
    expect(isOk(conflict)).toBe(false)

    const none = await handleRigPreviewOrProp(ctx, session, {
      tabId: session.tabId,
      action: 'attach_prop',
      propSpec: { targetBone: 'rightItem' }
    })
    expect(isOk(none)).toBe(false)

    const badScale = await handleRigPreviewOrProp(ctx, session, {
      tabId: session.tabId,
      action: 'attach_prop',
      propSpec: {
        builtinPreset: 'mc_axe',
        targetBone: 'rightItem',
        scale: [0.001, 1, 1]
      }
    })
    expect(isOk(badScale)).toBe(false)
  })

  it('attach_prop(target="draft") 隔离在草稿中，discard 自动清理、apply 提交至实时挂件', async () => {
    const { dir, animFile, baseAnim } = makeWorkspaceFixture()
    const seed = {
      projectId: 'proj_1',
      filePath: animFile,
      relativePath: 'resource_pack/animations/hero.animation.json',
      currentText: baseAnim,
      savedText: baseAnim
    } as EditorSession
    const ctx = makeMockContext(dir, seed)
    const session = (ctx as unknown as { __session: EditorSession }).__session

    const attachDraft = await animRigConfigOp(ctx, session, {
      tabId: session.tabId,
      target: 'draft',
      action: 'attach_prop',
      propSpec: { id: 'draft_sword', builtinPreset: 'mc_sword', targetBone: 'rightItem' }
    })
    expect(isOk(attachDraft)).toBe(true)
    expect(ensureModelAnimRuntime(session).attachments).toHaveLength(0)
    expect(ensureModelAnimRuntime(session).draft?.draftAttachments).toHaveLength(1)

    const getDraft = await animRigConfigOp(ctx, session, {
      tabId: session.tabId,
      target: 'draft',
      action: 'get'
    })
    expect(isOk(getDraft)).toBe(true)
    if (isOk(getDraft)) {
      const draftAtts = getDraft.value.attachments as readonly { readonly id: string }[]
      expect(draftAtts.map((a) => a.id)).toEqual(['draft_sword'])
    }

    const discarded = await animDraftDiscardOp(ctx, session, false)
    expect(isOk(discarded) && discarded.value.discarded).toBe(true)
    expect(ensureModelAnimRuntime(session).attachments).toHaveLength(0)
    expect(ensureModelAnimRuntime(session).draft).toBeNull()

    // 再次挂入草稿后 apply，则原子落入 live attachments
    const reattach = await animRigConfigOp(ctx, session, {
      tabId: session.tabId,
      target: 'draft',
      action: 'attach_prop',
      propSpec: { id: 'applied_sword', builtinPreset: 'mc_chokuto', targetBone: 'rightItem' }
    })
    expect(isOk(reattach)).toBe(true)
    const applied = await animDraftApplyOp(ctx, session, { tabId: session.tabId })
    expect(isOk(applied) && applied.value.applied).toBe(true)
    expect(ensureModelAnimRuntime(session).attachments.map((a) => a.id)).toEqual(['applied_sword'])
  })
})

describe('animRenderSheetOp & animRenderPreviewClipOp', () => {
  it('透传 outputFormat/motionTrails 与 previewClip 参数，并拦截超过 3.2MB 响应', async () => {
    const { dir, animFile, baseAnim } = makeWorkspaceFixture()
    const seed = {
      projectId: 'proj_1',
      filePath: animFile,
      relativePath: 'resource_pack/animations/hero.animation.json',
      currentText: baseAnim,
      savedText: baseAnim
    } as EditorSession
    const ctx = makeMockContext(dir, seed)
    const session = (ctx as unknown as { __session: EditorSession }).__session
    const reqMock = vi.fn()
    const rpc = { request: reqMock, reply: vi.fn() } as unknown as EditorRendererRpcPort

    reqMock.mockResolvedValueOnce(
      ok({
        pngBase64: 'V0VCUA==',
        mimeType: 'image/webp',
        imageBase64: 'V0VCUA==',
        width: 512,
        height: 256,
        cellCount: 2,
        trailMetrics: [
          {
            target: 'prop:sword_1:tip',
            peakSpeedPxPerSec: 42.5,
            peakSpeedTimeSec: 0.4,
            arcLengthPx: 28.2
          }
        ]
      })
    )
    const sheetRes = await animRenderSheetOp(ctx, {
      session,
      rpc,
      input: {
        tabId: session.tabId,
        outputFormat: 'webp',
        motionTrails: [{ target: 'prop:sword_1:tip', colorMode: 'speed_heatmap' }]
      }
    })
    expect(isOk(sheetRes)).toBe(true)
    if (isOk(sheetRes)) {
      expect(sheetRes.value.mimeType).toBe('image/webp')
      expect(sheetRes.value.trailMetrics?.[0]?.peakSpeedPxPerSec).toBe(42.5)
    }

    reqMock.mockResolvedValueOnce(
      ok({
        format: 'gif',
        mimeType: 'image/gif',
        dataBase64: 'R0lGODlh',
        byteLength: 4096,
        width: 256,
        height: 256,
        frameCount: 12,
        fps: 12,
        durationSec: 2
      })
    )
    const clipRes = await animRenderPreviewClipOp(ctx, {
      session,
      rpc,
      input: {
        tabId: session.tabId,
        format: 'gif',
        playbackSpeed: '0.5x',
        fps: 12,
        maxFrames: 24
      }
    })
    expect(isOk(clipRes)).toBe(true)
    expect(reqMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ method: 'model-anim:render-preview-clip', timeoutMs: 30_000 })
    )

    reqMock.mockResolvedValueOnce(
      ok({
        format: 'apng',
        mimeType: 'image/png',
        dataBase64: 'AAAA',
        byteLength: 4 * 1024 * 1024,
        width: 384,
        height: 384,
        frameCount: 48,
        fps: 24,
        durationSec: 2
      })
    )
    const tooBig = await animRenderPreviewClipOp(ctx, {
      session,
      rpc,
      input: { tabId: session.tabId, format: 'apng' }
    })
    expect(isOk(tooBig)).toBe(false)
  })
})
