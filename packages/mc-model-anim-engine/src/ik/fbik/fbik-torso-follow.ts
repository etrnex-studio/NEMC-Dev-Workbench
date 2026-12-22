/** FBIK 骨骼角色标记缓存、多段脊柱链、3 段柔弯映射与四肢索引查询工具（零堆分配）。 */
import type { RigPhysicsMeta } from '../../ir'
import {
  ROLE_CHEST,
  ROLE_OTHER,
  ROLE_PELVIS,
  ROLE_ROOT,
  ROLE_SPINE,
  ROLE_TAG_MAP
} from '../ik-pole-math'
import type { FbikRigContext, FbikWorkspace } from './fbik-types'

export { updateSubtreeFkFast } from '../ik-pole-math'

const LEG_ROLES = ['thigh_l', 'shin_l', 'foot_l', 'thigh_r', 'shin_r', 'foot_r'] as const

function assignLegRoleOrTip(limbs: Int32Array, nameOrRole: string | undefined, idx: number): void {
  if (!nameOrRole) return
  const lower = nameOrRole.toLowerCase()
  const lSlot = LEG_ROLES.indexOf(lower as (typeof LEG_ROLES)[number])
  if (lSlot >= 0 && (limbs[lSlot] as number) < 0) limbs[lSlot] = idx
  else if (lower === '__ik_tip_left_leg') limbs[2] = idx
  else if (lower === '__ik_tip_right_leg') limbs[5] = idx
}

function resolveArmSideCode(role: string | undefined): 0 | 1 | 2 {
  if (role === 'arm_l' || role === 'forearm_l' || role === 'hand_l') return 1
  if (role === 'arm_r' || role === 'forearm_r' || role === 'hand_r') return 2
  return 0
}

function resolveRoleEntry(
  bName: string,
  meta: RigPhysicsMeta,
  rolesLower: ReadonlyMap<string, string>
): { readonly role: string | undefined; readonly tag: number } {
  const role = meta.boneRoles[bName] ?? rolesLower.get(bName.toLowerCase())
  const tag = role ? (ROLE_TAG_MAP[role as keyof typeof ROLE_TAG_MAP] ?? ROLE_OTHER) : ROLE_OTHER
  return { role, tag }
}

function writeDefaultSpineWeights(weights: Float64Array, count: number): void {
  if (count <= 0) return
  if (count === 1) {
    weights[0] = 1
    return
  }
  if (count === 2) {
    weights[0] = 0.45
    weights[1] = 0.55
    return
  }
  if (count === 3) {
    weights[0] = 0.3
    weights[1] = 0.35
    weights[2] = 0.35
    return
  }
  const w = 1 / count
  for (let i = 0; i < count; i++) weights[i] = w
}

function normalizeSpineWeightBuffer(weights: Float64Array, count: number, wSum: number): void {
  if (wSum > 1e-8) {
    for (let i = 0; i < count; i++) weights[i] = (weights[i] as number) / wSum
  } else {
    writeDefaultSpineWeights(weights, count)
  }
}

function fillExplicitSpineChain(rigCtx: FbikRigContext, meta: RigPhysicsMeta): number {
  const srcChain = meta.spineChain ?? []
  const srcWeights = meta.spineWeights
  const { spineChainIndices: chain, spineChainWeights: weights } = rigCtx.internal
  const hasW = srcWeights?.length === srcChain.length
  let count = 0
  let wSum = 0
  for (let i = 0; i < srcChain.length && count < 8; i++) {
    const idx = rigCtx.hierarchy.indexByNameLower.get((srcChain[i] ?? '').toLowerCase())
    if (idx === undefined) continue
    chain[count] = idx
    const w = hasW ? Math.max(0, srcWeights[i] ?? 0) : 0
    weights[count++] = w
    wSum += w
  }
  normalizeSpineWeightBuffer(weights, count, hasW ? wSum : 0)
  return count
}

function populateSpineChainFromMeta(rigCtx: FbikRigContext, meta: RigPhysicsMeta): void {
  const {
    spineChainIndices: chain,
    spineChainWeights: weights,
    spineIndices,
    roleTags
  } = rigCtx.internal
  chain.fill(-1)
  weights.fill(0)
  let count = 0
  if (meta.spineChain && meta.spineChain.length > 0) {
    count = fillExplicitSpineChain(rigCtx, meta)
  } else {
    for (let i = 0; i < rigCtx.hierarchy.boneCount && count < 8; i++) {
      const baseTag = (roleTags[i] as number) & 127
      if (baseTag === ROLE_SPINE || baseTag === ROLE_CHEST) chain[count++] = i
    }
    writeDefaultSpineWeights(weights, count)
  }
  rigCtx.internal.spineChainCount = count
  if (count >= 2) {
    spineIndices[0] = chain[0] as number
    spineIndices[1] = chain[count - 1] as number
  } else if (count === 1) {
    const only = chain[0] as number
    spineIndices[((roleTags[only] as number) & 127) === ROLE_CHEST ? 1 : 0] = only
  }
}

function populateFlexSplitMappings(rigCtx: FbikRigContext, meta: RigPhysicsMeta): void {
  const { flexByLower, flexWeightsByLower } = rigCtx.internal
  const { indexByNameLower, parentIndices } = rigCtx.hierarchy
  for (const chain of meta.ikChains) {
    if (!chain.flexSplitBone || chain.bones.length < 2) continue
    const lowerIdx = indexByNameLower.get((chain.bones[1] ?? '').toLowerCase())
    const flexIdx = indexByNameLower.get(chain.flexSplitBone.toLowerCase())
    if (lowerIdx === undefined || flexIdx === undefined) continue
    if (parentIndices[lowerIdx] !== flexIdx) continue
    const rawW = chain.flexSplitWeights
    const w0 = rawW ? rawW[0] : 0.45
    const w1 = rawW ? rawW[1] : 0.55
    const sum = w0 + w1
    flexByLower[lowerIdx] = flexIdx
    flexWeightsByLower[lowerIdx * 2] = sum > 0 ? w0 / sum : 0.45
    flexWeightsByLower[lowerIdx * 2 + 1] = sum > 0 ? w1 / sum : 0.55
  }
}

/** 预编码骨架角色标记、多段脊柱链、3 段柔弯映射与双腿关节索引至紧凑缓冲区。 */
export function registerRigContextRoleTags(rigCtx: FbikRigContext, meta: RigPhysicsMeta): void {
  const { boneCount, boneNames } = rigCtx.hierarchy
  const {
    roleTags: tags,
    armSides,
    spineIndices: spineTriple,
    limbIndices: limbs
  } = rigCtx.internal
  const rolesLower = new Map<string, string>()
  for (const [k, r] of Object.entries(meta.boneRoles)) rolesLower.set(k.toLowerCase(), r)
  for (let i = 0; i < boneCount; i++) {
    const bName = boneNames[i] as string
    const { role, tag } = resolveRoleEntry(bName, meta, rolesLower)
    const baseTag = i === rigCtx.pelvisBoneIndex ? ROLE_PELVIS : tag
    tags[i] = bName.startsWith('__ik_tip_') ? baseTag | 128 : baseTag
    armSides[i] = resolveArmSideCode(role)
    if (tag === ROLE_SPINE && (spineTriple[0] as number) < 0) spineTriple[0] = i
    if (tag === ROLE_CHEST && (spineTriple[1] as number) < 0) spineTriple[1] = i
    if (tag === ROLE_ROOT && (spineTriple[2] as number) < 0) spineTriple[2] = i
    assignLegRoleOrTip(limbs, role, i)
    assignLegRoleOrTip(limbs, bName, i)
  }
  populateSpineChainFromMeta(rigCtx, meta)
  populateFlexSplitMappings(rigCtx, meta)
}

/** 读取预缓存的 [waist/spineIdx, chestIdx, rootIdx] 索引组。 */
export function getSpineBoneIndices(rigCtx: FbikRigContext): Int32Array {
  return rigCtx.internal.spineIndices
}

/** 读取预缓存的双腿骨骼索引组 [thighL, shinL, footL, thighR, shinR, footR]。 */
export function getRigLegIndices(rigCtx: FbikRigContext): Int32Array {
  return rigCtx.internal.limbIndices
}

const ROLE_LEG_TAG = ROLE_TAG_MAP.thigh_l ?? 7
const isLegTag = (tags: Uint8Array, idx: number): boolean =>
  idx >= 0 && ((tags[idx] as number) & 127) === ROLE_LEG_TAG

/** 判断指定末端槽位是否作用于左/右腿部链（0=非腿，1=左腿，2=右腿）。 */
export function classifyLegEffectorSide(
  rigCtx: FbikRigContext,
  ws: FbikWorkspace,
  slot: number
): 0 | 1 | 2 {
  const legs = rigCtx.internal.limbIndices
  const effIdx = ws.effectorBoneIndices[slot] as number
  if (effIdx < 0) return 0
  const direct = legs.indexOf(effIdx)
  if (direct >= 0) return direct < 3 ? 1 : 2
  const tags = rigCtx.internal.roleTags
  const first =
    (ws.chainLengths[slot] as number) > 0
      ? (ws.chainIndices[slot * (ws.boneCount > 1 ? ws.boneCount : 1)] as number)
      : -1
  if (!isLegTag(tags, effIdx) && !isLegTag(tags, first)) return 0
  return first === legs[3] || first === legs[4] ? 2 : 1
}

export function isTorsoBoundaryTag(tag: number): boolean {
  const base = tag & 127
  return base === ROLE_CHEST || base === ROLE_SPINE || base === ROLE_PELVIS || base === ROLE_ROOT
}

/** 判断骨骼是否属于躯干边界（chest / waist / pelvis / root）。 */
export function isSpineBoundaryBone(rigCtx: FbikRigContext, boneIdx: number): boolean {
  if (boneIdx < 0) return false
  if (boneIdx === rigCtx.pelvisBoneIndex) return true
  const tag = rigCtx.internal.roleTags[boneIdx] ?? ROLE_OTHER
  return isTorsoBoundaryTag(tag)
}
