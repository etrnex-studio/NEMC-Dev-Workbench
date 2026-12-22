/** 模型与动作 Agent 高语义校验子 schema（扁平对象、无动态键、无 oneOf）。 */
import { z } from 'zod'

export const idSchema = z.string().trim().min(1).max(128)
export const pathSchema = z.string().trim().min(1).max(1024)
export const boneNameSchema = z.string().trim().min(1).max(128)
export const boneNameListSchema = z.array(boneNameSchema).max(128)
export const vec3Schema = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()])
const vec2Schema = z.tuple([z.number().finite(), z.number().finite()])
export const animTargetSchema = z.enum(['draft', 'live'])
export const ikChainIdSchema = z.enum(['arm_l', 'arm_r', 'leg_l', 'leg_r'])
export const viewAngleSchema = z.enum(['three_quarter', 'front', 'side', 'top'])
export const interpolationSchema = z.enum(['linear', 'catmullrom', 'step', 'bezier'])
export const mirrorModeSchema = z.enum(['left_to_right', 'right_to_left', 'swap'])
export const resetLocalSchema = z.enum(['all', 'upper_body', 'lower_body', 'limbs'])

export const builtinPropPresetSchema = z.enum([
  'mc_sword',
  'mc_chokuto',
  'mc_axe',
  'mc_spear',
  'mc_shield'
])

const positiveBoxAxisSchema = z.number().finite().gt(0).max(256)
export const primitiveBoxPropSchema = z
  .object({
    size: z.tuple([positiveBoxAxisSchema, positiveBoxAxisSchema, positiveBoxAxisSchema]),
    pivotOffset: vec3Schema.optional(),
    tipMarker: z.boolean().optional()
  })
  .strict()

const propScaleAxisSchema = z.number().finite().min(0.01).max(32)
export const propScaleVec3Schema = z.tuple([
  propScaleAxisSchema,
  propScaleAxisSchema,
  propScaleAxisSchema
])

export const motionTrailSpecSchema = z
  .object({
    target: z.string().trim().min(1).max(160),
    colorMode: z.enum(['solid', 'speed_heatmap']).optional(),
    color: z.string().trim().min(1).max(32).optional(),
    samples: z.number().int().min(4).max(240).optional(),
    radiusPx: z.number().finite().min(0.05).max(8).optional()
  })
  .strict()

export const posePelvisSchema = z
  .object({
    positionOffset: vec3Schema.optional(),
    rotationDeg: vec3Schema.optional(),
    targetWorld: vec3Schema.optional()
  })
  .strict()

export const poseChestSchema = z
  .object({
    mode: z.enum(['chest_move', 'aim']),
    targetWorld: vec3Schema.optional(),
    rotationDeg: vec3Schema.optional(),
    stiffness: z.number().finite().min(0).max(1).optional()
  })
  .strict()

export const poseHeadSchema = z
  .object({ lookAtWorld: vec3Schema.optional(), rotationDeg: vec3Schema.optional() })
  .strict()

export const poseLimbsSchema = z
  .array(
    z
      .object({
        chain: ikChainIdSchema,
        targetWorld: vec3Schema,
        poleDirection: vec3Schema.optional(),
        blend: z.number().finite().min(0).max(1).optional()
      })
      .strict()
  )
  .max(4)

export const poseBatchFrameSchema = z
  .object({
    timeSec: z.number().finite().min(0).max(3600),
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

export const timelineStepSchema = z
  .object({
    op: z.enum([
      'set_keyframe',
      'delete_keyframe',
      'set_interpolation',
      'set_bezier_handles',
      'scale_speed',
      'mirror_pose',
      'euler_filter',
      'set_combat_window',
      'delete_combat_window',
      'set_effect_event',
      'delete_effect_event',
      'set_clip_meta'
    ]),
    boneName: boneNameSchema.optional(),
    channel: z.enum(['rotation', 'position', 'scale']).optional(),
    timeSec: z.number().finite().min(0).max(3600).optional(),
    value: vec3Schema.optional(),
    preValue: vec3Schema.optional(),
    postValue: vec3Schema.optional(),
    interpolation: interpolationSchema.optional(),
    bezierIn: vec2Schema.optional(),
    bezierOut: vec2Schema.optional(),
    startTimeSec: z.number().finite().min(0).max(3600).optional(),
    endTimeSec: z.number().finite().min(0).max(3600).optional(),
    speedScale: z.number().finite().min(0.05).max(20).optional(),
    mirrorMode: mirrorModeSchema.optional(),
    combatId: idSchema.optional(),
    combatKind: z.enum(['windup', 'active', 'hitstop', 'cancel', 'recovery']).optional(),
    label: z.string().trim().min(1).max(128).optional(),
    effectKind: z.enum(['sound_effects', 'particle_effects', 'timeline_events']).optional(),
    effectName: z.string().trim().min(1).max(256).optional(),
    effectLocator: boneNameSchema.optional(),
    effectPreEffectScript: z.string().max(1024).optional(),
    clipLengthSec: z.number().finite().min(0.01).max(3600).optional(),
    loopMode: z.enum(['loop', 'once', 'hold_on_last_frame']).optional(),
    overridePreviousAnimation: z.boolean().optional(),
    animTimeUpdate: z.string().max(1024).optional(),
    blendWeight: z.string().max(512).optional(),
    startDelay: z.string().max(512).optional(),
    loopDelay: z.string().max(512).optional(),
    extraFields: z.looseObject({}).optional()
  })
  .strict()
