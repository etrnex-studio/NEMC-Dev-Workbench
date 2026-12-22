/** 模型与动作检视用例及场景视图映射，并导出局部复位/镜像/提交辅助函数。 */
import {
  composePoseWithStance,
  eulerFromQuat,
  evaluateClipPose,
  getFormatProfile,
  solveSceneForwardKinematics,
  type AnimationClip,
  type BoneGroupNode,
  type EvaluatedBonePose,
  type RigPhysicsMeta,
  type SceneDocument,
  type StanceBasePoseConfig,
  type Vec3
} from '@workbench/mc-model-anim-engine'
import { isOk, ok, type Result } from '@workbench/shared'
import type {
  AnimInspectInput,
  AnimInspectResult,
  EditorTabSummary,
  JsonUiSceneView
} from '../../../../shared/dto/studio-editor'
import {
  buildValidationIssues,
  ensureModelAnimRuntime,
  resolveModelAnimContext,
  stripExternalPreviewRawText,
  type ResolvedModelAnimContext
} from '../model-anim'
import type { EditorRuntimeContext, EditorSession } from '../sessions'

export {
  collectResetBones,
  commitSolvedPoses,
  mirrorSolvedPoses,
  upsertClipKeyframe
} from './anim-ops.pose-commit'

const round4 = (n: number): number => (Object.is(n, -0) ? 0 : Number(n.toFixed(4)))
const roundVec3 = (v: Vec3): Vec3 => [round4(v[0]), round4(v[1]), round4(v[2])]

function summarizeInspectBones(opts: {
  readonly doc: SceneDocument
  readonly rigMeta: RigPhysicsMeta
  readonly stanceBasePose?: StanceBasePoseConfig
  readonly activeClip: AnimationClip | null
  readonly timeSec: number
}) {
  const order = getFormatProfile(opts.doc.formatId).eulerOrder
  const poses = opts.activeClip
    ? new Map(evaluateClipPose(opts.activeClip, opts.timeSec, { doc: opts.doc, eulerOrder: order }))
    : new Map<string, EvaluatedBonePose>()
  composePoseWithStance(poses, opts.stanceBasePose, { doc: opts.doc, eulerOrder: order })
  const fk = solveSceneForwardKinematics(opts.doc, { poses, eulerOrder: order })
  return Object.values(opts.doc.nodes)
    .filter((n): n is BoneGroupNode => n.kind === 'group')
    .map((b) => {
      const fkEntry = fk.get(b.id)
      const pose = poses.get(b.name)
      const parent = b.parentId ? (opts.doc.nodes[b.parentId]?.name ?? null) : null
      const limit = opts.rigMeta.jointLimits[b.name]
      return {
        name: b.name,
        role: opts.rigMeta.boneRoles[b.name] ?? 'custom',
        parent,
        origin: roundVec3(b.origin),
        worldPos: fkEntry ? roundVec3(fkEntry.worldPos) : roundVec3(b.origin),
        worldQuatDeg: fkEntry ? roundVec3(eulerFromQuat(fkEntry.worldQuat, order)) : [0, 0, 0],
        localPos: pose?.position ? roundVec3(pose.position) : [0, 0, 0],
        localRotDeg: pose?.rotationDeg ? roundVec3(pose.rotationDeg) : [0, 0, 0],
        ...(limit ? { jointLimit: limit } : {})
      }
    })
}

function summarizeInspectClips(v: ResolvedModelAnimContext, includeTracks: boolean | undefined) {
  return v.clips.map((c) => ({
    name: c.name,
    length: c.length,
    loop: c.loop,
    override: c.override,
    ...(c.animTimeUpdate !== undefined ? { animTimeUpdate: c.animTimeUpdate } : {}),
    ...(c.blendWeight !== undefined ? { blendWeight: c.blendWeight } : {}),
    ...(c.startDelay !== undefined ? { startDelay: c.startDelay } : {}),
    ...(c.loopDelay !== undefined ? { loopDelay: c.loopDelay } : {}),
    ...(c.extraFields && Object.keys(c.extraFields).length > 0
      ? { extraFields: c.extraFields }
      : {}),
    trackCount: c.tracks.length,
    ...(includeTracks ? { tracks: c.tracks } : {}),
    combatFrames: v.sidecar.combatFramesByClip?.[c.name] ?? [],
    effectEvents: c.effects,
    audioTrack: v.sidecar.audioTrackByClip?.[c.name] ?? null
  }))
}

function buildInspectExtras(v: ResolvedModelAnimContext, input: AnimInspectInput) {
  const { rigMeta } = v.sidecar
  return {
    lockedBones: rigMeta.lockedBones ?? [],
    ...(rigMeta.spineChain ? { spineChain: rigMeta.spineChain } : {}),
    ...(rigMeta.spineWeights ? { spineWeights: rigMeta.spineWeights } : {}),
    ikChains: rigMeta.ikChains.map((ch) => ({
      id: ch.id,
      name: ch.name,
      bones: ch.bones,
      effector: ch.effector,
      ...(ch.poleVector ? { poleVector: ch.poleVector } : {}),
      ...(ch.flexSplitBone ? { flexSplitBone: ch.flexSplitBone } : {}),
      ...(ch.flexSplitWeights ? { flexSplitWeights: ch.flexSplitWeights } : {})
    })),
    ...(input.includeAllCubes
      ? {
          cubes: Object.values(v.doc.nodes)
            .filter((n) => n.kind === 'cube')
            .map((c) => ({
              name: c.name,
              from: roundVec3(c.from),
              to: roundVec3(c.to),
              origin: roundVec3(c.origin)
            }))
        }
      : {}),
    ...(input.includeValidation
      ? {
          validation: buildValidationIssues({
            doc: v.doc,
            rawDoc: v.rawDoc,
            animText: v.effectiveAnimText,
            sidecar: v.sidecar,
            targetPlatform: 'all'
          })
        }
      : {})
  }
}

/** 检视当前模型骨架、关节限位、锁定骨骼、多段脊柱、IK 链摘要与动作片段状态。 */
export async function animInspectOp(
  ctx: EditorRuntimeContext,
  session: EditorSession,
  input: AnimInspectInput
): Promise<Result<AnimInspectResult>> {
  const resolved = await resolveModelAnimContext(ctx, session, {
    target: input.target ?? 'auto',
    clipName: input.clipName,
    requireClip: false
  })
  if (!isOk(resolved)) return resolved
  const v = resolved.value
  const timeSec = input.timeSec ?? 0
  const rt = ensureModelAnimRuntime(session)
  return ok({
    tabId: session.tabId,
    target: input.target === 'live' || !v.hasDraft ? 'live' : 'draft',
    targetSource: v.targetSource,
    filePath: session.filePath,
    mountedAnimPath: v.mountedFilePath,
    timeSec,
    bones: summarizeInspectBones({
      doc: v.doc,
      rigMeta: v.sidecar.rigMeta,
      stanceBasePose: v.sidecar.stanceBasePose,
      activeClip: v.activeClip,
      timeSec
    }),
    bendConfig: (v.sidecar.bendConfig ?? null) as Record<string, unknown> | null,
    stanceBasePose: (v.sidecar.stanceBasePose ?? null) as Record<string, unknown> | null,
    clips: summarizeInspectClips(v, input.includeTracks),
    activeClipName: v.activeClip ? v.activeClip.name : null,
    attachments: rt.attachments,
    previewModel: stripExternalPreviewRawText(rt.previewModel),
    draftStatus: {
      hasDraft: v.hasDraft,
      baseChanged: v.baseChanged,
      draftId: rt.draft ? rt.draft.draftId : null,
      draftLabel: rt.draft ? rt.draft.label : null
    },
    ...buildInspectExtras(v, input)
  })
}

export function buildModelAnimSceneView(
  summary: EditorTabSummary,
  selectedPath: string | null
): JsonUiSceneView {
  return {
    ...summary,
    rgba: new Uint8Array(0),
    width: 0,
    height: 0,
    scale: 1,
    namespace: '',
    ref: '',
    refs: [],
    scenarios: [],
    tree: [],
    nodes: [],
    labels: [],
    diagnostics: [],
    renderMs: 0,
    selectedPath,
    target: 'live'
  }
}
