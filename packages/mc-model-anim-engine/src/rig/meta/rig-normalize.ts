/** 模型重载后将缓存 RigPhysicsMeta 与当前骨骼对齐，并自动迁移旧启发式误判角色与 3 段柔弯拓扑。 */
import type {
  RigBoneRole,
  RigIkChain,
  RigJointLimit,
  RigMassOverride,
  RigPhysicsMeta,
  SceneDocument
} from '../../ir'
import { inferRigPhysicsMeta } from '../auto-rig'
import {
  applyFlexSplitLimits,
  DEFAULT_FLEX_SPLIT_WEIGHTS,
  defaultSpineWeightsForCount,
  findFlexSplitBone
} from '../auto-rig-chains'

const FORBIDDEN_RECORD_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

const VIRTUAL_BEND_BONE_NAMES = new Set<string>([
  'rightforearm',
  'leftforearm',
  'rightshin',
  'leftshin',
  'pelvis',
  'waist',
  'chest'
])

const MULTI_TORSO_PAT =
  /torso_?mid|mid_?torso|torso_?lower|lower_?torso|torso_?upper|upper_?torso|upper_?chest/i

function setSafeProp<T>(target: Record<string, T>, key: string, value: T): void {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true
  })
}

function syncRecordByDoc<T>(
  source: Readonly<Record<string, T>>,
  byLower: ReadonlyMap<string, string>,
  opts: { readonly missingSet: Set<string>; readonly preserveVirtualBend?: boolean }
): Record<string, T> {
  const out: Record<string, T> = {}
  for (const [name, val] of Object.entries(source)) {
    const lower = name.toLowerCase()
    const actual = byLower.get(lower)
    if (!actual || FORBIDDEN_RECORD_KEYS.has(actual)) {
      if (
        opts.preserveVirtualBend &&
        VIRTUAL_BEND_BONE_NAMES.has(lower) &&
        !FORBIDDEN_RECORD_KEYS.has(name)
      ) {
        setSafeProp(out, name, val)
        continue
      }
      opts.missingSet.add(name)
      continue
    }
    setSafeProp(out, actual, val)
  }
  return out
}

function normalizeFlexWeightsPair(
  raw: readonly [number, number] | undefined
): readonly [number, number] {
  if (!raw) return DEFAULT_FLEX_SPLIT_WEIGHTS
  const [w0, w1] = raw
  const sum = w0 + w1
  if (!Number.isFinite(w0) || !Number.isFinite(w1) || w0 < 0 || w1 < 0 || sum <= 0) {
    return DEFAULT_FLEX_SPLIT_WEIGHTS
  }
  return [w0 / sum, w1 / sum]
}

function normalizeSingleIkChain(
  ch: RigIkChain,
  ctx: {
    readonly doc: SceneDocument
    readonly boneRoles: Readonly<Record<string, RigBoneRole>>
    readonly byLower: ReadonlyMap<string, string>
    readonly missingSet: Set<string>
  }
): RigIkChain | null {
  const bones: string[] = []
  let valid = true
  for (const b of ch.bones) {
    const actual = ctx.byLower.get(b.toLowerCase())
    if (!actual) {
      ctx.missingSet.add(b)
      valid = false
    } else bones.push(actual)
  }
  const actualEff = ctx.byLower.get(ch.effector.toLowerCase())
  if (!actualEff) {
    ctx.missingSet.add(ch.effector)
    valid = false
  }
  if (!valid || !actualEff) return null
  let flexSplitBone: string | undefined
  let flexSplitWeights: readonly [number, number] | undefined
  if (ch.flexSplitBone) {
    const actualFlex = ctx.byLower.get(ch.flexSplitBone.toLowerCase())
    if (actualFlex) {
      flexSplitBone = actualFlex
      flexSplitWeights = normalizeFlexWeightsPair(ch.flexSplitWeights)
    } else {
      ctx.missingSet.add(ch.flexSplitBone)
    }
  } else if (bones.length === 2) {
    const detected = findFlexSplitBone(ctx.doc, ctx.boneRoles, [
      bones[0] as string,
      bones[1] as string
    ])
    if (detected) {
      flexSplitBone = detected
      flexSplitWeights = DEFAULT_FLEX_SPLIT_WEIGHTS
    }
  }
  const { flexSplitBone: _oldFb, flexSplitWeights: _oldFw, ...baseChain } = ch
  return {
    ...baseChain,
    bones,
    effector: actualEff,
    ...(flexSplitBone ? { flexSplitBone, flexSplitWeights } : {})
  }
}

function filterValidIkChains(
  chains: readonly RigIkChain[],
  ctx: {
    readonly doc: SceneDocument
    readonly boneRoles: Readonly<Record<string, RigBoneRole>>
    readonly byLower: ReadonlyMap<string, string>
    readonly missingSet: Set<string>
  }
): RigIkChain[] {
  const out: RigIkChain[] = []
  for (const ch of chains) {
    const norm = normalizeSingleIkChain(ch, ctx)
    if (norm) out.push(norm)
  }
  return out
}

function isDefaultTorsoLimit(lim: RigJointLimit | undefined): boolean {
  if (!lim) return false
  return (
    lim.min[0] === -25 &&
    lim.min[1] === -30 &&
    lim.min[2] === -18 &&
    lim.max[0] === 30 &&
    lim.max[1] === 30 &&
    lim.max[2] === 18
  )
}

function migrateStaleAuxWeaponRoles(
  boneRoles: Record<string, RigBoneRole>,
  massOverrides: Record<string, RigMassOverride>,
  inferred: RigPhysicsMeta
): void {
  for (const [boneName, role] of Object.entries(boneRoles)) {
    if (role !== 'weapon' || !/elbow|knee/i.test(boneName)) continue
    const nextRole = inferred.boneRoles[boneName]
    if (!nextRole || nextRole === 'weapon') continue
    boneRoles[boneName] = nextRole
    const curMass = massOverrides[boneName]
    if (
      curMass &&
      curMass.density === 0.5 &&
      curMass.mass === undefined &&
      !inferred.massOverrides[boneName]
    ) {
      delete massOverrides[boneName]
    }
  }
}

function demoteEmptyBodyRole(
  boneName: string,
  boneRoles: Record<string, RigBoneRole>,
  ctx: {
    readonly jointLimits: Record<string, RigJointLimit>
    readonly massOverrides: Record<string, RigMassOverride>
    readonly inferred: RigPhysicsMeta
  }
): void {
  boneRoles[boneName] = 'custom'
  const curMass = ctx.massOverrides[boneName]
  if (
    curMass?.density === 1.2 &&
    curMass.mass === undefined &&
    !ctx.inferred.massOverrides[boneName]
  ) {
    delete ctx.massOverrides[boneName]
  }
  if (!ctx.inferred.jointLimits[boneName] && isDefaultTorsoLimit(ctx.jointLimits[boneName])) {
    delete ctx.jointLimits[boneName]
  }
}

function shouldPromoteTorsoRole(
  boneName: string,
  role: RigBoneRole,
  nextRole: RigBoneRole
): boolean {
  if (role === 'pelvis' && /waist/i.test(boneName) && nextRole === 'spine') return true
  return (
    role === 'custom' &&
    MULTI_TORSO_PAT.test(boneName) &&
    (nextRole === 'spine' || nextRole === 'chest')
  )
}

function migrateStaleTorsoRoles(
  boneRoles: Record<string, RigBoneRole>,
  ctx: {
    readonly jointLimits: Record<string, RigJointLimit>
    readonly massOverrides: Record<string, RigMassOverride>
    readonly inferred: RigPhysicsMeta
  }
): void {
  for (const [boneName, role] of Object.entries(boneRoles)) {
    const nextRole = ctx.inferred.boneRoles[boneName]
    if (!nextRole || nextRole === role) continue
    if (boneName.toLowerCase() === 'body' && role === 'chest' && nextRole === 'custom') {
      demoteEmptyBodyRole(boneName, boneRoles, ctx)
      continue
    }
    if (!shouldPromoteTorsoRole(boneName, role, nextRole)) continue
    boneRoles[boneName] = nextRole
    if (!ctx.jointLimits[boneName] && ctx.inferred.jointLimits[boneName]) {
      ctx.jointLimits[boneName] = ctx.inferred.jointLimits[boneName]
    }
    if (!ctx.massOverrides[boneName] && ctx.inferred.massOverrides[boneName]) {
      ctx.massOverrides[boneName] = ctx.inferred.massOverrides[boneName]
    }
  }
}

function normalizeLockedBones(
  raw: readonly string[] | undefined,
  fallback: readonly string[] | undefined,
  byLower: ReadonlyMap<string, string>
): readonly string[] | undefined {
  const source = raw ?? fallback
  if (source === undefined) return undefined
  const out: string[] = []
  const seen = new Set<string>()
  for (const name of source) {
    const actual = byLower.get(name.toLowerCase())
    if (!actual || seen.has(actual.toLowerCase())) continue
    seen.add(actual.toLowerCase())
    out.push(actual)
  }
  return out
}

function fallbackInferredSpine(inferred: RigPhysicsMeta) {
  return {
    ...(inferred.spineChain ? { spineChain: inferred.spineChain } : {}),
    ...(inferred.spineWeights ? { spineWeights: inferred.spineWeights } : {})
  }
}

function resolveValidSpineBone(
  rawName: string | undefined,
  seen: Set<string>,
  ctx: {
    readonly byLower: ReadonlyMap<string, string>
    readonly boneRoles: Readonly<Record<string, RigBoneRole>>
  }
): string | null {
  if (!rawName) return null
  const actual = ctx.byLower.get(rawName.toLowerCase())
  if (!actual) return null
  const lower = actual.toLowerCase()
  if (seen.has(lower) || (lower === 'body' && ctx.boneRoles[actual] === 'custom')) return null
  seen.add(lower)
  return actual
}

function collectValidSpineEntries(
  srcChain: readonly string[],
  srcWeights: readonly number[] | undefined,
  ctx: {
    readonly byLower: ReadonlyMap<string, string>
    readonly boneRoles: Readonly<Record<string, RigBoneRole>>
  }
): { readonly chain: string[]; readonly weights: number[]; readonly hasWeights: boolean } {
  const hasWeights = srcWeights?.length === srcChain.length
  const chain: string[] = []
  const weights: number[] = []
  const seen = new Set<string>()
  for (let i = 0; i < srcChain.length; i++) {
    const actual = resolveValidSpineBone(srcChain[i], seen, ctx)
    if (!actual) continue
    chain.push(actual)
    if (hasWeights) weights.push(srcWeights[i] ?? 0)
  }
  return { chain, weights, hasWeights }
}

function normalizeSpineMeta(
  meta: RigPhysicsMeta,
  ctx: {
    readonly byLower: ReadonlyMap<string, string>
    readonly boneRoles: Readonly<Record<string, RigBoneRole>>
    readonly inferred: RigPhysicsMeta
  }
): { readonly spineChain?: readonly string[]; readonly spineWeights?: readonly number[] } {
  const srcChain = meta.spineChain
  if (!srcChain || srcChain.length === 0) return fallbackInferredSpine(ctx.inferred)
  const { chain, weights, hasWeights } = collectValidSpineEntries(srcChain, meta.spineWeights, ctx)
  if (chain.length === 0) return fallbackInferredSpine(ctx.inferred)
  const sum = weights.reduce((acc, v) => acc + v, 0)
  const finalWeights =
    hasWeights && sum > 0 ? weights.map((v) => v / sum) : defaultSpineWeightsForCount(chain.length)
  return { spineChain: chain, spineWeights: finalWeights }
}

/** 将缓存 RigPhysicsMeta 与重新加载后的场景骨骼对齐，标记增删骨骼并迁移旧启发式误判角色。 */
export function normalizeRigMeta(
  doc: SceneDocument,
  meta: RigPhysicsMeta
): {
  readonly meta: RigPhysicsMeta
  readonly missingBones: readonly string[]
  readonly addedBones: readonly string[]
} {
  const byLower = new Map<string, string>()
  for (const node of Object.values(doc.nodes)) {
    if (node.kind === 'group') byLower.set(node.name.toLowerCase(), node.name)
  }
  const inferred = inferRigPhysicsMeta(doc)
  const missingSet = new Set<string>()
  const addedBones: string[] = []
  const boneRoles = syncRecordByDoc(meta.boneRoles, byLower, { missingSet })
  const jointLimits = syncRecordByDoc(meta.jointLimits, byLower, {
    missingSet,
    preserveVirtualBend: true
  })
  const massOverrides = syncRecordByDoc(meta.massOverrides, byLower, { missingSet })
  migrateStaleAuxWeaponRoles(boneRoles, massOverrides, inferred)
  migrateStaleTorsoRoles(boneRoles, { jointLimits, massOverrides, inferred })
  for (const actual of byLower.values()) {
    if (boneRoles[actual] !== undefined) continue
    addedBones.push(actual)
    boneRoles[actual] = inferred.boneRoles[actual] ?? 'custom'
    if (inferred.jointLimits[actual]) jointLimits[actual] = inferred.jointLimits[actual]
    if (inferred.massOverrides[actual]) massOverrides[actual] = inferred.massOverrides[actual]
  }
  const validChains = filterValidIkChains(meta.ikChains, { doc, boneRoles, byLower, missingSet })
  const ikChains = validChains.length > 0 ? validChains : inferred.ikChains
  applyFlexSplitLimits(ikChains, boneRoles, jointLimits)
  const lockedBones = normalizeLockedBones(meta.lockedBones, inferred.lockedBones, byLower)
  const spineMeta = normalizeSpineMeta(meta, { byLower, boneRoles, inferred })
  const structureChanged = addedBones.length > 0 || missingSet.size > 0
  const { lockedBones: _oldLocked, spineChain: _oldSc, spineWeights: _oldSw, ...restMeta } = meta
  return {
    meta: {
      ...restMeta,
      skeletonKind: structureChanged ? inferred.skeletonKind : meta.skeletonKind,
      boneRoles,
      ikChains,
      jointLimits,
      massOverrides,
      ...(lockedBones !== undefined ? { lockedBones } : {}),
      ...spineMeta
    },
    missingBones: [...missingSet],
    addedBones
  }
}
