/** 模型与动作编辑器 Agent 协同、草稿提案、渲染器 RPC 与高语义工具 IPC 入参 zod schema。 */
import { z } from 'zod'
import {
  animTargetSchema,
  boneNameListSchema,
  boneNameSchema,
  builtinPropPresetSchema,
  idSchema,
  ikChainIdSchema,
  interpolationSchema,
  mirrorModeSchema,
  motionTrailSpecSchema,
  pathSchema,
  poseBatchFrameSchema,
  poseChestSchema,
  poseHeadSchema,
  poseLimbsSchema,
  posePelvisSchema,
  primitiveBoxPropSchema,
  propScaleVec3Schema,
  resetLocalSchema,
  timelineStepSchema,
  vec3Schema,
  viewAngleSchema
} from './model-anim.agent-subschemas'

const exportTargetPlatformSchema = z.enum(['bedrock', 'geckolib4', 'player_animator', 'all'])

export const animDraftPreviewSchema = z.object({ tabId: idSchema }).strict()
export const animDraftApplySchema = z
  .object({
    tabId: idSchema,
    overwrite: z.boolean().optional(),
    notifyRenderer: z.boolean().optional()
  })
  .strict()
export const animDraftDiscardSchema = z
  .object({ tabId: idSchema, notifyRenderer: z.boolean().optional() })
  .strict()

export const animValidateSchema = z
  .object({
    tabId: idSchema,
    target: z.enum(['auto', 'draft', 'live']).optional(),
    targetPlatform: exportTargetPlatformSchema.optional(),
    clipName: z.string().trim().min(1).max(128).optional()
  })
  .strict()

export const animValidateSaveSchema = z
  .object({
    tabId: idSchema,
    targetPlatform: exportTargetPlatformSchema.optional(),
    confirmSave: z.boolean().optional(),
    includeDraft: z.boolean().optional(),
    overwrite: z.boolean().optional(),
    mcdkSaveId: z
      .string()
      .regex(/^s[0-9a-f]{10}$/)
      .optional()
  })
  .strict()

const previewModelStateSchema = z
  .object({
    kind: z.enum(['builtin', 'project', 'external']),
    variant: z.enum(['steve', 'alex']).optional(),
    filePath: pathSchema.nullable().optional(),
    relativePath: pathSchema.nullable().optional(),
    name: z.string().trim().min(1).max(128).nullable().optional(),
    contentHash: z
      .string()
      .trim()
      .regex(/^[a-f0-9]{16,64}$/i)
      .nullable()
      .optional(),
    rawText: z
      .string()
      .max(16 * 1024 * 1024)
      .nullable()
      .optional(),
    fileExt: z.enum(['.geo.json', '.bbmodel']).nullable().optional()
  })
  .strict()

const attachmentStateSchema = z
  .object({
    id: idSchema,
    sourceKind: z.enum(['project', 'builtin_preset', 'primitive_box']).optional(),
    filePath: pathSchema.optional(),
    builtinPreset: builtinPropPresetSchema.optional(),
    primitiveBox: primitiveBoxPropSchema.optional(),
    targetBone: boneNameSchema,
    offset: vec3Schema,
    rotationDeg: vec3Schema,
    scale: vec3Schema
  })
  .strict()

export const syncAnimMetaSchema = z
  .object({
    tabId: idSchema,
    previewModel: previewModelStateSchema.nullable().optional(),
    attachments: z.array(attachmentStateSchema).max(32).optional(),
    notifyRenderer: z.boolean().optional()
  })
  .strict()

export const rendererRpcReplySchema = z
  .object({
    requestId: idSchema,
    ok: z.boolean(),
    result: z.unknown().optional(),
    errorCode: z.string().trim().min(1).max(128).optional(),
    errorMessage: z.string().max(1024).optional()
  })
  .strict()

export const animSessionsSchema = z.object({ projectId: idSchema.optional() }).strict()

export const animOpenSchema = z
  .object({
    projectId: idSchema,
    filePath: pathSchema.optional(),
    animationPath: pathSchema.optional(),
    builtinVariant: z.enum(['steve', 'alex']).optional(),
    clipName: z.string().trim().min(1).max(128).optional(),
    focus: z.boolean().optional()
  })
  .strict()

export const animInspectSchema = z
  .object({
    tabId: idSchema,
    target: animTargetSchema.optional(),
    clipName: z.string().trim().min(1).max(128).optional(),
    timeSec: z.number().finite().min(0).max(3600).optional(),
    includeTracks: z.boolean().optional(),
    includeAllCubes: z.boolean().optional(),
    includeValidation: z.boolean().optional()
  })
  .strict()

export const animRenderSheetSchema = z
  .object({
    tabId: idSchema,
    target: z.enum(['live', 'draft', 'overlay']).optional(),
    clipName: z.string().trim().min(1).max(128).optional(),
    timestamps: z.array(z.number().finite().min(0).max(3600)).min(1).max(8).optional(),
    views: z.array(viewAngleSchema).min(1).max(4).optional(),
    cellWidth: z.number().int().min(128).max(512).optional(),
    cellHeight: z.number().int().min(128).max(512).optional(),
    showGuides: z.boolean().optional(),
    outputFormat: z.enum(['png', 'webp']).optional(),
    motionTrails: z.array(motionTrailSpecSchema).max(8).optional()
  })
  .strict()

export const animRenderPreviewClipSchema = z
  .object({
    tabId: idSchema,
    target: z.enum(['live', 'draft', 'overlay']).optional(),
    clipName: z.string().trim().min(1).max(128).optional(),
    view: viewAngleSchema.optional(),
    format: z.enum(['gif', 'apng']).optional(),
    playbackSpeed: z.enum(['0.25x', '0.5x', '1x']).optional(),
    fps: z.number().int().min(6).max(24).optional(),
    maxFrames: z.number().int().min(2).max(48).optional(),
    width: z.number().int().min(128).max(384).optional(),
    height: z.number().int().min(128).max(384).optional(),
    startTimeSec: z.number().finite().min(0).max(3600).optional(),
    endTimeSec: z.number().finite().min(0).max(3600).optional(),
    showGuides: z.boolean().optional(),
    motionTrails: z.array(motionTrailSpecSchema).max(8).optional()
  })
  .strict()

export const animPoseIkSchema = z
  .object({
    tabId: idSchema,
    target: animTargetSchema.optional(),
    clipName: z.string().trim().min(1).max(128).optional(),
    timeSec: z.number().finite().min(0).max(3600).optional(),
    pelvis: posePelvisSchema.optional(),
    chest: poseChestSchema.optional(),
    head: poseHeadSchema.optional(),
    limbs: poseLimbsSchema.optional(),
    groundFeet: z.boolean().optional(),
    lockTorso: z.boolean().optional(),
    lockedBones: boneNameListSchema.optional(),
    mirror: mirrorModeSchema.optional(),
    resetLocal: resetLocalSchema.optional(),
    interpolation: interpolationSchema.optional()
  })
  .strict()

export const animPoseIkBatchSchema = z
  .object({
    tabId: idSchema,
    target: animTargetSchema.optional(),
    clipName: z.string().trim().min(1).max(128).optional(),
    frames: z.array(poseBatchFrameSchema).min(1).max(256),
    lockedBones: boneNameListSchema.optional(),
    lockTorso: z.boolean().optional(),
    groundFeet: z.boolean().optional(),
    interpolation: interpolationSchema.optional(),
    decimate: z.boolean().optional(),
    posTolerance: z.number().finite().min(0.001).max(10).optional(),
    rotToleranceDeg: z.number().finite().min(0.01).max(45).optional()
  })
  .strict()

export const animSimulatePhysicsSchema = z
  .object({
    tabId: idSchema,
    target: animTargetSchema.optional(),
    clipName: z.string().trim().min(1).max(128).optional(),
    mode: z.enum([
      'throw_catch',
      'apex_aim',
      'obb_bounce',
      'secondary_spring',
      'space_switch',
      'ik_follow'
    ]),
    boneName: boneNameSchema.optional(),
    chain: ikChainIdSchema.optional(),
    referenceBone: boneNameSchema.optional(),
    localOffset: vec3Schema.optional(),
    poleDirection: vec3Schema.optional(),
    sampleFps: z.number().int().min(5).max(120).optional(),
    lockedBones: boneNameListSchema.optional(),
    lockTorso: z.boolean().optional(),
    startTimeSec: z.number().finite().min(0).max(3600).optional(),
    endTimeSec: z.number().finite().min(0).max(3600).optional(),
    startPos: vec3Schema.optional(),
    apexPos: vec3Schema.optional(),
    targetPos: vec3Schema.optional(),
    arcHeightOffset: z.number().finite().min(0.1).max(500).optional(),
    initialVelocity: vec3Schema.optional(),
    initialAngularVelDeg: vec3Schema.optional(),
    gravityY: z.number().finite().min(-5000).max(0).optional(),
    groundY: z.number().finite().min(-500).max(500).optional(),
    restitution: z.number().finite().min(0).max(1).optional(),
    friction: z.number().finite().min(0).max(2).optional(),
    springChainId: z.string().trim().min(1).max(64).optional(),
    maxDepth: z.number().int().min(1).max(32).optional(),
    excludeBones: z.array(boneNameSchema).max(64).optional(),
    stiffness: z.number().finite().min(0).max(1e6).optional(),
    damping: z.number().finite().min(0).max(1).optional(),
    mass: z.number().finite().min(0.01).max(1000).optional(),
    maxAngleDeg: z.number().finite().min(0).max(180).optional(),
    gravityScale: z.number().finite().min(-100).max(100).optional(),
    windVec: vec3Schema.optional(),
    dragFactor: z.number().finite().min(0).max(1e6).optional(),
    additive: z.boolean().optional(),
    spaceTarget: z.enum(['world', 'parent', 'bone']).optional(),
    spaceReferenceBone: boneNameSchema.optional(),
    posTolerance: z.number().finite().min(0.001).max(10).optional(),
    rotToleranceDeg: z.number().finite().min(0.01).max(45).optional()
  })
  .strict()

export const animEditTimelineSchema = z
  .object({
    tabId: idSchema,
    target: animTargetSchema.optional(),
    clipName: z.string().trim().min(1).max(128).optional(),
    label: z.string().trim().min(1).max(80).optional(),
    steps: z.array(timelineStepSchema).min(1).max(64)
  })
  .strict()

export const animRigConfigSchema = z
  .object({
    tabId: idSchema,
    target: animTargetSchema.optional(),
    action: z.enum([
      'get',
      'auto_rig',
      'set_rig_meta',
      'set_dqs_bend',
      'set_stance_pose',
      'switch_preview_model',
      'attach_prop',
      'remove_prop',
      'list_poses',
      'save_pose',
      'apply_pose',
      'delete_pose'
    ]),
    previewVariant: z.enum(['steve', 'alex']).optional(),
    previewModelPath: pathSchema.optional(),
    rigPatch: z
      .object({
        lockedBones: boneNameListSchema.optional(),
        flexSplitOverrides: z
          .array(
            z
              .object({
                chainId: idSchema,
                weights: z.tuple([
                  z.number().finite().min(0).max(1),
                  z.number().finite().min(0).max(1)
                ])
              })
              .strict()
          )
          .max(16)
          .optional(),
        spineWeights: z.array(z.number().finite().min(0).max(1)).min(1).max(8).optional()
      })
      .strict()
      .optional(),
    bendPatch: z
      .object({
        enabled: z.boolean().optional(),
        deformationMode: z.enum(['flexible_dqs', 'rigid_approx']).optional(),
        splitTorso: z.boolean().optional(),
        torsoSplitMode: z.enum(['two_seg_legacy', 'three_seg']).optional(),
        torsoSplitRatio: z.number().finite().min(0.3).max(0.7).optional(),
        dqsRingCount: z.number().int().min(6).max(8).optional()
      })
      .strict()
      .optional(),
    stancePatch: z
      .object({
        enabled: z.boolean().optional(),
        squatDepth: z.number().finite().min(0).max(1).optional(),
        armBend: z.number().finite().min(0).max(1).optional(),
        captureFromClipTimeSec: z.number().finite().min(0).max(3600).optional()
      })
      .strict()
      .optional(),
    propSpec: z
      .object({
        id: idSchema.optional(),
        filePath: pathSchema.optional(),
        builtinPreset: builtinPropPresetSchema.optional(),
        primitiveBox: primitiveBoxPropSchema.optional(),
        targetBone: boneNameSchema,
        offset: vec3Schema.optional(),
        rotationDeg: vec3Schema.optional(),
        scale: propScaleVec3Schema.optional()
      })
      .strict()
      .optional(),
    propId: idSchema.optional(),
    poseName: z.string().trim().min(1).max(128).optional(),
    poseScope: z.enum(['all', 'upper_body', 'lower_body']).optional(),
    clipName: z.string().trim().min(1).max(128).optional(),
    timeSec: z.number().finite().min(0).max(3600).optional()
  })
  .strict()
