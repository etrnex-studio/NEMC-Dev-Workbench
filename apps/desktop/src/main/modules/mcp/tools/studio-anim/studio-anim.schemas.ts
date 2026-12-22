/** studio_anim MCP 工具共用扁平 Zod 子 schema（零 oneOf / propertyNames）。 */
import { z } from 'zod'

export const animTabIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .describe('模型/动作编辑标签页 ID（由 studio_anim_sessions 或 studio_anim_open 返回）')

export const animTargetSchema = z
  .enum(['draft', 'live'])
  .default('draft')
  .describe('操作目标：draft（默认，隔离草稿轨道）或 live（直接作用于实时画布）')

export const boneNameSchema = z.string().trim().min(1).max(128)
export const boneNameListSchema = z.array(boneNameSchema).max(128)
export const vec3Schema = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()])
const vec2Schema = z.tuple([z.number().finite(), z.number().finite()])
export const ikChainIdSchema = z.enum(['arm_l', 'arm_r', 'leg_l', 'leg_r'])
export const viewAngleSchema = z.enum(['three_quarter', 'front', 'side', 'top'])
export const interpolationSchema = z.enum(['linear', 'catmullrom', 'step', 'bezier'])
export const mirrorModeSchema = z.enum(['left_to_right', 'right_to_left', 'swap'])
export const resetLocalSchema = z.enum(['all', 'upper_body', 'lower_body', 'limbs'])
export const exportTargetPlatformSchema = z.enum(['bedrock', 'geckolib4', 'player_animator', 'all'])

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
    target: z.string().trim().min(1).max(160).describe('骨骼名、定位点名或 prop:<id>:tip'),
    colorMode: z
      .enum(['solid', 'speed_heatmap'])
      .optional()
      .describe('轨迹着色模式：solid 纯色或 speed_heatmap 速度热力（蓝->金->红）'),
    color: z.string().trim().min(1).max(32).optional().describe('纯色模式十六进制色值'),
    samples: z.number().int().min(4).max(240).optional().describe('采样点数（4~240）'),
    radiusPx: z.number().finite().min(0.05).max(8).optional().describe('3D Tube 半径（px）')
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
  .object({
    lookAtWorld: vec3Schema.optional(),
    rotationDeg: vec3Schema.optional()
  })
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
    timeSec: z.number().finite().min(0).max(3600).describe('帧时刻（秒）'),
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
    combatId: z.string().trim().min(1).max(128).optional(),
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
