/** 末端效应器 IK 链预编译、3 段柔弯过渡骨解析、肩部参考解析与有效地面目标初始化。 */
import {
  resolveChainPoleRefIndex,
  ROLE_ARM_LIMB,
  ROLE_ARM_ROOT,
  ROLE_CHEST,
  ROLE_LEG_LIMB,
  ROLE_OTHER,
  ROLE_SPINE
} from '../ik-pole-math'
import {
  EFF_FLAG_HAS_FLOOR,
  EFF_FLAG_PIN_POS,
  EFF_FLAG_PIN_ROT,
  EFF_FLAG_TIP_BONE,
  EFF_FLAG_TORSO_FOLLOW,
  EFF_FLAG_TWO_BONE,
  EFF_FLAG_UNDER_SPINE,
  SC_AUX_SLOT,
  SC_EFF_COUNT,
  SC_FALLBACK_UPPER_IDX,
  SC_FALLBACK_UPPER_REACH,
  SC_GROUND_Y,
  SC_HAS_GROUND_Y,
  SC_REQ_CHAIN_LEN,
  SC_SHOULDER_IDX,
  SC_SHOULDER_REACH,
  type CompiledEffectorBuffers,
  type EffectorTopoCache
} from './fbik-scratch-layout'
import { isSpineBoundaryBone, isTorsoBoundaryTag } from './fbik-torso-follow'
import type { FbikEffector, FbikRigContext, FbikWorkspace } from './fbik-types'

type EffList = readonly FbikEffector[]

function writeShoulderResult(ws: FbikWorkspace, effSlot: number): void {
  const sc = ws.stepScratch
  const sIdx = sc[SC_SHOULDER_IDX] as number
  const fIdx = sc[SC_FALLBACK_UPPER_IDX] as number
  ws.effectorShoulderIndices[effSlot] =
    sIdx >= 0 ? sIdx : fIdx >= 0 ? fIdx : (ws.effectorBoneIndices[effSlot] as number)
  ws.effectorMaxReach[effSlot] =
    sIdx >= 0
      ? (sc[SC_SHOULDER_REACH] as number)
      : fIdx >= 0
        ? (sc[SC_FALLBACK_UPPER_REACH] as number)
        : 0
}

function compileUpperLimb(ctx: FbikRigContext, ws: FbikWorkspace, effSlot: number): boolean {
  const effIdx = ws.effectorBoneIndices[effSlot] as number
  const tags = ctx.internal.roleTags
  if (effIdx < 0 || isTorsoBoundaryTag(tags[effIdx] as number)) return false
  const parents = ctx.hierarchy.parentIndices
  const wp = ws.fkWorkspace.worldPos
  const sc = ws.stepScratch
  let cur = parents[effIdx] as number
  let prev = effIdx
  let distSum = 0
  let step = 0
  sc[SC_SHOULDER_IDX] = tags[effIdx] === ROLE_ARM_ROOT ? effIdx : -1
  sc[SC_SHOULDER_REACH] = sc[SC_FALLBACK_UPPER_REACH] = 0
  sc[SC_FALLBACK_UPPER_IDX] = -1
  let underSpine = false
  while (cur >= 0) {
    const c3 = cur * 3
    const p3 = prev * 3
    const dx = (wp[c3] as number) - (wp[p3] as number)
    const dy = (wp[c3 + 1] as number) - (wp[p3 + 1] as number)
    const dz = (wp[c3 + 2] as number) - (wp[p3 + 2] as number)
    distSum += Math.sqrt(dx * dx + dy * dy + dz * dz)
    step += 1
    const tag = tags[cur] as number
    if (tag === ROLE_ARM_ROOT && (sc[SC_SHOULDER_IDX] as number) < 0) {
      sc[SC_SHOULDER_IDX] = cur
      sc[SC_SHOULDER_REACH] = distSum
    } else if (isTorsoBoundaryTag(tag)) {
      underSpine = tag === ROLE_CHEST || tag === ROLE_SPINE
      break
    } else if (step <= 3) {
      sc[SC_FALLBACK_UPPER_IDX] = cur
      sc[SC_FALLBACK_UPPER_REACH] = distSum
    }
    prev = cur
    cur = parents[cur] as number
  }
  writeShoulderResult(ws, effSlot)
  return underSpine
}

function resolveBoneIndexByName(rigCtx: FbikRigContext, name: string | undefined): number {
  return name
    ? (rigCtx.indexByName.get(name) ??
        rigCtx.hierarchy.indexByNameLower.get(name.toLowerCase()) ??
        -1)
    : -1
}

function resolveEffectorBoneIndex(rigCtx: FbikRigContext, eff: FbikEffector): number {
  if (eff.boneIndex !== undefined) return eff.boneIndex
  return resolveBoneIndexByName(rigCtx, eff.boneName)
}

function encodeEffectorMask(eff: FbikEffector): number {
  return (
    (eff.solverMode === 'two_bone' ? EFF_FLAG_TWO_BONE : 0) |
    (eff.pinTranslation === true ? EFF_FLAG_PIN_POS : 0) |
    (eff.pinRotation === true ? EFF_FLAG_PIN_ROT : 0) |
    (eff.torsoFollow === true ? EFF_FLAG_TORSO_FOLLOW : 0) |
    (eff.floorY !== undefined ? EFF_FLAG_HAS_FLOOR : 0)
  )
}

function encodeEffectorScalars(
  eb: CompiledEffectorBuffers,
  slot: number,
  eff: FbikEffector
): number {
  const mask = encodeEffectorMask(eff)
  eb.flags[slot] = mask
  const f4 = slot * 4
  const p3 = slot * 3
  const rw = eff.weight
  eb.floats[f4] = rw === undefined ? 1 : rw < 0 ? 0 : rw > 1 ? 1 : rw
  const follow = (mask & EFF_FLAG_TORSO_FOLLOW) !== 0
  eb.floats[f4 + 1] = follow ? Math.max(0.5, Math.min(0.95, eff.reachThreshold ?? 0.88)) : 0.88
  eb.floats[f4 + 2] = follow ? Math.max(0, Math.min(1, eff.torsoStiffness ?? 0.5)) : 0.5
  eb.floats[f4 + 3] = eff.floorY ?? 0
  const pole = eff.poleVector
  for (let k = 0; k < 3; k++) eb.poles[p3 + k] = pole ? (pole[k] as number) : k === 2 ? -1 : 0
  return mask
}

function writeEffectorFlexWeights(ctx: FbikRigContext, ws: FbikWorkspace, eff: FbikEffector): void {
  const slot = ws.stepScratch[SC_AUX_SLOT] as number
  const eb = ws.internal.compiledEffectors
  const flexIdx = eb.flexBoneIndices[slot] as number
  const w2 = slot * 2
  if (flexIdx < 0) {
    eb.flexWeights[w2] = eb.flexWeights[w2 + 1] = 0
    return
  }
  if (eff.flexSplitWeights) {
    const [a, b] = eff.flexSplitWeights
    const sum = a + b
    if (Number.isFinite(a) && Number.isFinite(b) && a >= 0 && b >= 0 && sum > 0) {
      eb.flexWeights[w2] = a / sum
      eb.flexWeights[w2 + 1] = b / sum
      return
    }
  }
  const stride = ws.boneCount > 1 ? ws.boneCount : 1
  const lowerIdx = ws.chainIndices[slot * stride] as number
  if (lowerIdx >= 0 && (ctx.internal.flexByLower[lowerIdx] as number) === flexIdx) {
    eb.flexWeights[w2] = ctx.internal.flexWeightsByLower[lowerIdx * 2] as number
    eb.flexWeights[w2 + 1] = ctx.internal.flexWeightsByLower[lowerIdx * 2 + 1] as number
    return
  }
  eb.flexWeights[w2] = 0.45
  eb.flexWeights[w2 + 1] = 0.55
}

function matchesEffTopo(cache: EffectorTopoCache, effs: EffList, effCount: number): boolean {
  for (let e = 0; e < effCount; e++) {
    const eff = effs[e]
    if (!eff) return false
    if (
      eff.boneName !== cache.names[e] ||
      eff.boneIndex !== cache.indices[e] ||
      eff.solverMode !== cache.modes[e] ||
      eff.chainLength !== cache.lens[e] ||
      eff.torsoFollow !== cache.follows[e] ||
      eff.flexSplitBone !== cache.flexNames[e]
    )
      return false
  }
  return true
}

function resolveEffTopoFlag(ctx: FbikRigContext, ws: FbikWorkspace, eff: FbikEffector): number {
  const slot = ws.stepScratch[SC_AUX_SLOT] as number
  const bIdx = ws.effectorBoneIndices[slot] as number
  const tags = ctx.internal.roleTags
  let topoFlag = ((tags[bIdx] as number) & 128) !== 0 ? EFF_FLAG_TIP_BONE : 0
  if (eff.chainLength !== 0 && compileUpperLimb(ctx, ws, slot)) topoFlag |= EFF_FLAG_UNDER_SPINE
  return topoFlag
}

function isMidFlexTransitionBone(
  ctx: FbikRigContext,
  opts: {
    readonly cur: number
    readonly prevIdx: number
    readonly explicitFlexIdx: number
    readonly isTwoBone: boolean
  }
): boolean {
  const { cur, prevIdx, explicitFlexIdx, isTwoBone } = opts
  if (explicitFlexIdx >= 0 && cur === explicitFlexIdx) return true
  if (prevIdx >= 0 && (ctx.internal.flexByLower[prevIdx] as number) === cur) return true
  if (!isTwoBone || prevIdx < 0) return false
  const tags = ctx.internal.roleTags
  if (((tags[cur] as number) & 127) !== ROLE_OTHER) return false
  const pIdx = ctx.hierarchy.parentIndices[cur] as number
  if (pIdx < 0) return false
  const prevTag = (tags[prevIdx] as number) & 127
  const parentTag = (tags[pIdx] as number) & 127
  return (
    (prevTag === ROLE_ARM_LIMB && parentTag === ROLE_ARM_ROOT) ||
    (prevTag === ROLE_LEG_LIMB && parentTag === ROLE_LEG_LIMB)
  )
}

function walkEffChainBones(
  ctx: FbikRigContext,
  ws: FbikWorkspace,
  eff: FbikEffector
): { readonly len: number; readonly resolvedFlex: number } {
  const slot = ws.stepScratch[SC_AUX_SLOT] as number
  const bIdx = ws.effectorBoneIndices[slot] as number
  const stride = ws.boneCount > 1 ? ws.boneCount : 1
  const reqLen = ws.stepScratch[SC_REQ_CHAIN_LEN] as number
  const maxLen = stride < reqLen ? stride : reqLen
  const stopAtTorso = eff.torsoFollow === true || eff.solverMode === 'two_bone'
  const explicitFlexIdx = resolveBoneIndexByName(ctx, eff.flexSplitBone)
  const isTwoBone = eff.solverMode === 'two_bone'
  const parents = ctx.hierarchy.parentIndices
  let len = 0
  let resolvedFlex = -1
  let cur = parents[bIdx] as number
  while (cur >= 0 && len < maxLen) {
    if (stopAtTorso && isSpineBoundaryBone(ctx, cur)) break
    const prevIdx = len === 1 ? (ws.chainIndices[slot * stride] as number) : -1
    if (
      resolvedFlex < 0 &&
      isMidFlexTransitionBone(ctx, { cur, prevIdx, explicitFlexIdx, isTwoBone })
    ) {
      resolvedFlex = cur
      cur = parents[cur] as number
      continue
    }
    ws.chainIndices[slot * stride + len++] = cur
    cur = parents[cur] as number
  }
  return { len, resolvedFlex }
}

function fillEffChain(ctx: FbikRigContext, ws: FbikWorkspace, eff: FbikEffector): number {
  const slot = ws.stepScratch[SC_AUX_SLOT] as number
  const eb = ws.internal.compiledEffectors
  const mask = encodeEffectorScalars(eb, slot, eff)
  const bIdx = ws.effectorBoneIndices[slot] as number
  if (bIdx < 0 || bIdx >= ctx.hierarchy.boneCount) return 0
  const topoFlag = resolveEffTopoFlag(ctx, ws, eff)
  eb.flags[slot] = mask | topoFlag
  const { len, resolvedFlex } = walkEffChainBones(ctx, ws, eff)
  ws.chainLengths[slot] = len
  eb.flexBoneIndices[slot] = len >= 2 ? resolvedFlex : -1
  writeEffectorFlexWeights(ctx, ws, eff)
  eb.poleRefIndices[slot] = resolveChainPoleRefIndex(ctx, ws, {
    slot,
    isUnderSpine: (topoFlag & EFF_FLAG_UNDER_SPINE) !== 0,
    len,
    tags: ctx.internal.roleTags,
    spineTriple: ctx.internal.spineIndices
  })
  return topoFlag
}

/** 预编译全部末端效应器的 IK 骨骼链、过渡柔弯骨、肩部参考索引、伸展距离与脊柱驱动资格。 */
export function compileFbikEffectorChains(
  ctx: FbikRigContext,
  effs: EffList,
  ws: FbikWorkspace
): number {
  const effCount = effs.length < ws.effectorCount ? effs.length : ws.effectorCount
  const eb = ws.internal.compiledEffectors
  const cache = ws.internal.effectorTopo
  if (cache.rigCtx === ctx && cache.count === effCount && matchesEffTopo(cache, effs, effCount)) {
    for (let e = 0; e < effCount; e++) {
      const eff = effs[e] as FbikEffector
      eb.flags[e] = encodeEffectorScalars(eb, e, eff) | (cache.topoFlags[e] as number)
      ws.stepScratch[SC_AUX_SLOT] = e
      writeEffectorFlexWeights(ctx, ws, eff)
    }
    return effCount
  }
  const count = ctx.hierarchy.boneCount
  ws.effectorBoneIndices.fill(-1)
  ws.chainLengths.fill(0)
  ws.effectorShoulderIndices.fill(-1)
  ws.effectorMaxReach.fill(0)
  eb.flags.fill(0)
  eb.floats.fill(0)
  eb.poleRefIndices.fill(-1)
  eb.initReach.fill(0)
  eb.baseTargetY.fill(0)
  eb.prevBendValid.fill(0)
  eb.nextBendValid.fill(0)
  eb.flexBoneIndices.fill(-1)
  eb.flexWeights.fill(0)
  for (let e = 0; e < effCount; e++) {
    const eff = effs[e]
    if (!eff) continue
    ws.effectorBoneIndices[e] = resolveEffectorBoneIndex(ctx, eff)
    ws.stepScratch[SC_REQ_CHAIN_LEN] = eff.chainLength ?? count
    ws.stepScratch[SC_AUX_SLOT] = e
    cache.names[e] = eff.boneName
    cache.indices[e] = eff.boneIndex
    cache.modes[e] = eff.solverMode
    cache.lens[e] = eff.chainLength
    cache.follows[e] = eff.torsoFollow
    cache.flexNames[e] = eff.flexSplitBone
    cache.topoFlags[e] = fillEffChain(ctx, ws, eff)
  }
  cache.rigCtx = ctx
  cache.count = effCount
  return effCount
}

/** 初始化有效目标缓冲区并应用单末端 floorY 与全局 groundY，同时记录双骨初始伸展距。 */
export function initEffectiveTargets(effs: EffList, effCount: number, ws: FbikWorkspace): void {
  const { effectiveTargets: dst, fkWorkspace: fk, stepScratch: sc } = ws
  const eb = ws.internal.compiledEffectors
  const stride = ws.boneCount > 1 ? ws.boneCount : 1
  const gY = sc[SC_HAS_GROUND_Y] === 1 ? (sc[SC_GROUND_Y] as number) : -Infinity
  sc[SC_EFF_COUNT] = effCount < ws.effectorCount ? effCount : ws.effectorCount
  for (let e = 0; e < effCount; e++) {
    const eff = effs[e]
    const o = e * 3
    if (!eff) {
      dst[o] = dst[o + 1] = dst[o + 2] = 0
      eb.initReach[e] = 0
      continue
    }
    const tx = (dst[o] = eff.targetPos[0])
    const fy = eff.floorY ?? gY
    const ty = (dst[o + 1] = fy > eff.targetPos[1] ? fy : eff.targetPos[1])
    const tz = (dst[o + 2] = eff.targetPos[2])
    eb.baseTargetY[e] = ty
    if (((eb.flags[e] as number) & EFF_FLAG_TWO_BONE) === 0 || (ws.chainLengths[e] as number) < 2) {
      eb.initReach[e] = 0
      continue
    }
    const u3 = (ws.chainIndices[e * stride + 1] as number) * 3
    const dx = tx - (fk.worldPos[u3] as number)
    const dy = ty - (fk.worldPos[u3 + 1] as number)
    const dz = tz - (fk.worldPos[u3 + 2] as number)
    eb.initReach[e] = Math.sqrt(dx * dx + dy * dy + dz * dz)
  }
}
