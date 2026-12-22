/** 模型与动作 Agent DTO 共享基础类型。 */

export interface ModelAnimDraftSummary {
  readonly affectedClips: readonly string[]
  readonly affectedBones: readonly string[]
  readonly keyframeDelta: number
  readonly trackDelta?: number
  readonly hasSidecarChanges: boolean
  readonly notes?: string
}

export interface SessionPreviewModelState {
  readonly kind: 'builtin' | 'project' | 'external'
  readonly variant?: 'steve' | 'alex'
  readonly filePath?: string | null
  readonly relativePath?: string | null
  readonly name?: string | null
  readonly contentHash?: string | null
  readonly rawText?: string | null
  readonly fileExt?: '.geo.json' | '.bbmodel' | null
}

export type BuiltinPropPreset = 'mc_sword' | 'mc_chokuto' | 'mc_axe' | 'mc_spear' | 'mc_shield'

export interface PrimitiveBoxPropSpec {
  readonly size: readonly [number, number, number]
  readonly pivotOffset?: readonly [number, number, number]
  readonly tipMarker?: boolean
}

type AttachmentSourceKind = 'project' | 'builtin_preset' | 'primitive_box'

export interface SessionAttachmentState {
  readonly id: string
  readonly sourceKind?: AttachmentSourceKind
  readonly filePath?: string
  readonly builtinPreset?: BuiltinPropPreset
  readonly primitiveBox?: PrimitiveBoxPropSpec
  readonly targetBone: string
  readonly offset: readonly [number, number, number]
  readonly rotationDeg: readonly [number, number, number]
  readonly scale: readonly [number, number, number]
}

export interface AnimValidationIssue {
  readonly severity: 'error' | 'warning' | 'info'
  readonly code: string
  readonly message: string
  readonly clipName?: string
  readonly boneName?: string
  readonly suggestedRigBone?: string
}

export type ContactSheetViewAngle = 'three_quarter' | 'front' | 'side' | 'top'

export type RenderContactSheetOutputFormat = 'png' | 'webp'

export type MotionTrailColorMode = 'solid' | 'speed_heatmap'

export interface MotionTrailSpec {
  readonly target: string
  readonly colorMode?: MotionTrailColorMode
  readonly color?: string
  readonly samples?: number
  readonly radiusPx?: number
}

export interface MotionTrailMetric {
  readonly target: string
  readonly peakSpeedPxPerSec: number
  readonly peakSpeedTimeSec: number
  readonly arcLengthPx: number
}
