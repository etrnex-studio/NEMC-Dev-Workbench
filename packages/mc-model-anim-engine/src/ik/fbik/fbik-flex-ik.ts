/** 3 段柔弯四肢（Upper -> Flex -> Lower -> Effector）零堆分配精确 Newton-Raphson 求解器（支持外铰链偏移骨架）。 */
import { DEG_TO_RAD } from '../../math'
import {
  applyConjugatedDeltaToBuf,
  clampQuatBufferSwingTwist,
  mulScratchQuats,
  rotateScratchVec17ByQuat
} from '../joint-limits'
import { ROLE_ARM_LIMB, ROLE_ARM_ROOT } from '../ik-pole-math'
import { updateSubtreeFkFast } from './fbik-torso-follow'
import type { FbikRigContext, FbikWorkspace } from './fbik-types'

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v)

function normVec(buf: Float64Array, off: number, dim: number): boolean {
  let sq = 0
  for (let k = 0; k < dim; k++) sq += (buf[off + k] as number) ** 2
  const len = Math.sqrt(sq)
  if (len <= 1e-6) return false
  for (let k = 0; k < dim; k++) buf[off + k] = (buf[off + k] as number) / len
  return true
}

function projectOrthogonal(ls: Float64Array, uOff: number, inOutOff: number): boolean {
  let dot = 0
  for (let k = 0; k < 3; k++) dot += (ls[inOutOff + k] as number) * (ls[uOff + k] as number)
  for (let k = 0; k < 3; k++) {
    ls[inOutOff + k] = (ls[inOutOff + k] as number) - (ls[uOff + k] as number) * dot
  }
  return normVec(ls, inOutOff, 3)
}

function writeUnitQuatAB(ws: FbikWorkspace, offA: number, offB: number): void {
  const { legScratch: ls, stepScratch: buf } = ws
  let rawDot = 0
  for (let k = 0; k < 3; k++) rawDot += (ls[offA + k] as number) * (ls[offB + k] as number)
  const dot = clamp(rawDot, -1, 1)
  if (dot > 1 - 1e-9) {
    buf[17] = buf[18] = buf[19] = 0
    buf[20] = 1
    return
  }
  const rx = Math.abs(ls[offA] as number) < 0.9 ? 1 : 0
  if (dot < -1 + 1e-9) {
    buf[17] = -(ls[offA + 2] as number) * (1 - rx)
    buf[18] = (ls[offA + 2] as number) * rx
    buf[19] = (ls[offA] as number) * (1 - rx) - (ls[offA + 1] as number) * rx
    buf[20] = 0
  } else {
    for (let k = 0; k < 3; k++) {
      const a = (k + 1) % 3
      const b = (k + 2) % 3
      buf[17 + k] =
        (ls[offA + a] as number) * (ls[offB + b] as number) -
        (ls[offA + b] as number) * (ls[offB + a] as number)
    }
    buf[20] = 1 + dot
  }
  normVec(buf, 17, 4)
}

function resolveFlexHingeSign(ctx: FbikRigContext, lc: Float64Array): 1 | -1 {
  const flexLim = ctx.limitSpecs[lc[8] as number]
  const lowLim = ctx.limitSpecs[lc[1] as number]
  const lim = flexLim ?? lowLim
  if (lim) return lim.minX >= -1e-4 ? 1 : -1
  const upTag = (ctx.internal.roleTags[lc[0] as number] as number) & 127
  return upTag === ROLE_ARM_ROOT || upTag === ROLE_ARM_LIMB ? 1 : -1
}

/** 计算 3 段柔弯在关节限位允许范围内的最大总折弯角（弧度）。 */
export function resolveFlexThetaMax(
  ctx: FbikRigContext,
  lc: Float64Array,
  hingeSign: 1 | -1
): number {
  const w1 = lc[9] as number
  const w2 = lc[10] as number
  const flexLim = ctx.limitSpecs[lc[8] as number]
  const lowLim = ctx.limitSpecs[lc[1] as number]
  let maxT = Math.PI
  if (flexLim && w1 > 1e-6) {
    const deg = hingeSign > 0 ? Math.max(0, flexLim.maxX) : Math.max(0, -flexLim.minX)
    maxT = Math.min(maxT, (deg * DEG_TO_RAD) / w1)
  }
  if (lowLim && w2 > 1e-6) {
    const deg = hingeSign > 0 ? Math.max(0, lowLim.maxX) : Math.max(0, -lowLim.minX)
    maxT = Math.min(maxT, (deg * DEG_TO_RAD) / w2)
  }
  return clamp(maxT, 0, Math.PI)
}

function accumulateEffOffsetToScratch17(
  ctx: FbikRigContext,
  ws: FbikWorkspace,
  lc: Float64Array
): void {
  const lowerIdx = lc[1] as number
  const effIdx = lc[2] as number
  const { localPos: lp } = ws.localPose
  const { baseLocalPos: bp, baseLocalQuats: bq, parentIndices: parents } = ctx.hierarchy
  const sc = ws.stepScratch
  sc[17] = sc[18] = sc[19] = 0
  let cur = effIdx
  let guard = 0
  while (cur >= 0 && cur !== lowerIdx && guard < 16) {
    for (let k = 0; k < 3; k++) sc[17 + k] = (sc[17 + k] as number) + (lp[cur * 3 + k] as number)
    const p = parents[cur] as number
    if (p >= 0 && p !== lowerIdx) {
      sc[20] = 1
      rotateScratchVec17ByQuat(bq, p * 4, sc)
    }
    cur = p
    guard += 1
  }
  if (cur !== lowerIdx) {
    for (let k = 0; k < 3; k++) sc[17 + k] = bp[effIdx * 3 + k] as number
  }
}

/** 将 Upper -> Flex -> Lower -> Effector 三段局部偏移写入 lc[12..20]（含外铰链 Z 偏移）。 */
export function writeFlexRestSegmentsToCore(
  ctx: FbikRigContext,
  ws: FbikWorkspace,
  lc: Float64Array
): boolean {
  const [upperIdx, lowerIdx, effIdx, flexIdx] = [
    lc[0] as number,
    lc[1] as number,
    lc[2] as number,
    lc[8] as number
  ]
  if (upperIdx < 0 || lowerIdx < 0 || effIdx < 0 || flexIdx < 0) return false
  const lp = ws.localPose.localPos
  const bq = ctx.hierarchy.baseLocalQuats
  const sc = ws.stepScratch
  for (let k = 0; k < 3; k++) {
    lc[12 + k] = lp[flexIdx * 3 + k] as number
    lc[15 + k] = lp[lowerIdx * 3 + k] as number
  }
  accumulateEffOffsetToScratch17(ctx, ws, lc)
  sc[20] = 1
  rotateScratchVec17ByQuat(bq, lowerIdx * 4, sc)
  rotateScratchVec17ByQuat(bq, flexIdx * 4, sc)
  for (let k = 0; k < 3; k++) lc[18 + k] = sc[17 + k] as number
  for (let k = 0; k < 3; k++) sc[17 + k] = lc[15 + k] as number
  sc[20] = 1
  rotateScratchVec17ByQuat(bq, flexIdx * 4, sc)
  for (let k = 0; k < 3; k++) lc[15 + k] = sc[17 + k] as number
  return true
}

/** 计算给定总折弯角 theta（弧度）下末端在 Upper 局部空间中的精确位置，结果写入 lc[21..23] 并返回距离平方。 */
export function evalFlexLocalPosSq(lc: Float64Array, theta: number, hingeSign: number): number {
  const phi1 = hingeSign * (lc[9] as number) * theta
  const phi = hingeSign * theta
  const c1 = Math.cos(phi1)
  const s1 = Math.sin(phi1)
  const c = Math.cos(phi)
  const s = Math.sin(phi)
  const my = lc[16] as number
  const mz = lc[17] as number
  const by = lc[19] as number
  const bz = lc[20] as number
  const ex = (lc[12] as number) + (lc[15] as number) + (lc[18] as number)
  const ey = (lc[13] as number) + (my * c1 - mz * s1) + (by * c - bz * s)
  const ez = (lc[14] as number) + (my * s1 + mz * c1) + (by * s + bz * c)
  lc[21] = ex
  lc[22] = ey
  lc[23] = ez
  return ex * ex + ey * ey + ez * ez
}

function iterateFlexOffsetNewton(ls: Float64Array, lc: Float64Array, thetaMax: number): number {
  const hingeSign = ls[47] as number
  const targetDistSq = (ls[46] as number) ** 2
  const w1 = lc[9] as number
  const [my, mz, by, bz] = [lc[16] as number, lc[17] as number, lc[19] as number, lc[20] as number]
  let [lo, hi] = [0, thetaMax]
  const d0Sq = evalFlexLocalPosSq(lc, 0, hingeSign)
  const dMaxSq = evalFlexLocalPosSq(lc, thetaMax, hingeSign)
  const spanSq = Math.max(1e-8, d0Sq - dMaxSq)
  let theta = clamp(((d0Sq - targetDistSq) / spanSq) * thetaMax, 1e-6, thetaMax - 1e-6)
  const tolSq = 1e-11 * Math.max(1, d0Sq)
  for (let it = 0; it < 8; it++) {
    const [phi1, phi] = [hingeSign * w1 * theta, hingeSign * theta]
    const [c1, s1, c, s] = [Math.cos(phi1), Math.sin(phi1), Math.cos(phi), Math.sin(phi)]
    const [mRotY, mRotZ, bRotY, bRotZ] = [
      my * c1 - mz * s1,
      my * s1 + mz * c1,
      by * c - bz * s,
      by * s + bz * c
    ]
    const ex = (lc[12] as number) + (lc[15] as number) + (lc[18] as number)
    const ey = (lc[13] as number) + mRotY + bRotY
    const ez = (lc[14] as number) + mRotZ + bRotZ
    const g = ex * ex + ey * ey + ez * ez - targetDistSq
    if (Math.abs(g) <= tolSq) break
    if (g > 0) lo = theta
    else hi = theta
    const dey = -hingeSign * (w1 * mRotZ + bRotZ)
    const dez = hingeSign * (w1 * mRotY + bRotY)
    const gp = 2 * (ey * dey + ez * dez)
    const cand = Math.abs(gp) > 1e-12 ? theta - g / gp : (lo + hi) * 0.5
    theta = cand > lo && cand < hi ? cand : (lo + hi) * 0.5
  }
  return theta
}

/** 精确求解外铰链 + 2px 过渡段 3 骨总折弯角（自动扣除 bind-pose 初始折角），写入 ls[46] 与 lc[21..23]。 */
function solveFlexThetaExact(ls: Float64Array, lc: Float64Array, thetaMax: number): void {
  const hingeSign = ls[47] as number
  const dSq = (ls[46] as number) ** 2
  const straightSq = evalFlexLocalPosSq(lc, 0, hingeSign)
  if (dSq >= straightSq - 1e-6 || thetaMax <= 1e-6) {
    ls[46] = 0
    evalFlexLocalPosSq(lc, 0, hingeSign)
    return
  }
  const minSq = evalFlexLocalPosSq(lc, thetaMax, hingeSign)
  if (dSq <= minSq + 1e-10) {
    ls[46] = thetaMax
    evalFlexLocalPosSq(lc, thetaMax, hingeSign)
    return
  }
  const theta = iterateFlexOffsetNewton(ls, lc, thetaMax)
  ls[46] = theta
  evalFlexLocalPosSq(lc, theta, hingeSign)
}

function alignUpperToFlexPlane(ctx: FbikRigContext, ws: FbikWorkspace, lc: Float64Array): void {
  const upperIdx = lc[0] as number
  if (ctx.internal.lockedMask[upperIdx] === 1) return
  const { legScratch: ls, stepScratch: sc } = ws
  // 第一步：将 Upper 局部精确末端方向 e(theta*) 旋转至世界目标方向 targetDir (ls[0..2])
  sc[17] = lc[21] as number
  sc[18] = lc[22] as number
  sc[19] = lc[23] as number
  sc[20] = 1
  rotateScratchVec17ByQuat(ws.fkWorkspace.worldQuats, upperIdx * 4, sc)
  for (let k = 0; k < 3; k++) ls[9 + k] = sc[17 + k] as number
  if (!normVec(ls, 9, 3)) return
  writeUnitQuatAB(ws, 9, 0)
  sc[29] = upperIdx
  sc[30] = ctx.hierarchy.parentIndices[upperIdx] as number
  applyConjugatedDeltaToBuf(ws.localPose.localQuat, ws.fkWorkspace.worldQuats, sc)
  if (ctx.limitSpecs[upperIdx]) {
    clampQuatBufferSwingTwist(ws.localPose.localQuat, upperIdx * 4, ctx.limitSpecs[upperIdx])
  }
  updateSubtreeFkFast(ctx, ws, upperIdx)
  // 第二步（含 theta=0 超距伸直帧）：沿 targetDir 滚转对齐铰链轴 +X 至极平面，防止超距扭转漂移
  const s = -(ls[47] as number)
  ls[18] = ((ls[1] as number) * (ls[5] as number) - (ls[2] as number) * (ls[4] as number)) * s
  ls[19] = ((ls[2] as number) * (ls[3] as number) - (ls[0] as number) * (ls[5] as number)) * s
  ls[20] = ((ls[0] as number) * (ls[4] as number) - (ls[1] as number) * (ls[3] as number)) * s
  if (!projectOrthogonal(ls, 0, 18)) return
  sc[17] = sc[20] = 1
  sc[18] = sc[19] = 0
  rotateScratchVec17ByQuat(ws.fkWorkspace.worldQuats, upperIdx * 4, sc)
  for (let k = 0; k < 3; k++) ls[15 + k] = sc[17 + k] as number
  if (!projectOrthogonal(ls, 0, 15)) return
  writeUnitQuatAB(ws, 15, 18)
  sc[29] = upperIdx
  sc[30] = ctx.hierarchy.parentIndices[upperIdx] as number
  applyConjugatedDeltaToBuf(ws.localPose.localQuat, ws.fkWorkspace.worldQuats, sc)
  if (ctx.limitSpecs[upperIdx]) {
    clampQuatBufferSwingTwist(ws.localPose.localQuat, upperIdx * 4, ctx.limitSpecs[upperIdx])
  }
  updateSubtreeFkFast(ctx, ws, upperIdx)
}

function evalYzErrSq(ls: Float64Array, lc: Float64Array, theta: number): number {
  evalFlexLocalPosSq(lc, theta, ls[47] as number)
  const dy = (lc[22] as number) - (ls[16] as number)
  const dz = (lc[23] as number) - (ls[17] as number)
  return dy * dy + dz * dz
}

function refineThetaInClampedUpperPlane(
  ctx: FbikRigContext,
  ws: FbikWorkspace,
  lc: Float64Array
): void {
  const upperIdx = lc[0] as number
  const { legScratch: ls, stepScratch: sc, fkWorkspace: fk } = ws
  evalFlexLocalPosSq(lc, ls[46] as number, ls[47] as number)
  sc[17] = lc[21] as number
  sc[18] = lc[22] as number
  sc[19] = lc[23] as number
  sc[20] = 1
  rotateScratchVec17ByQuat(fk.worldQuats, upperIdx * 4, sc)
  for (let k = 0; k < 3; k++) ls[9 + k] = sc[17 + k] as number
  if (!normVec(ls, 9, 3)) return
  let dot = 0
  for (let k = 0; k < 3; k++) dot += (ls[9 + k] as number) * (ls[k] as number)
  if (dot >= 1 - 1e-4) return
  for (let k = 0; k < 3; k++) {
    sc[17 + k] = (lc[5 + k] as number) - (fk.worldPos[upperIdx * 3 + k] as number)
  }
  sc[20] = -1
  rotateScratchVec17ByQuat(fk.worldQuats, upperIdx * 4, sc)
  ls[16] = sc[18] as number
  ls[17] = sc[19] as number
  const thetaMax = resolveFlexThetaMax(ctx, lc, (ls[47] as number) > 0 ? 1 : -1)
  let bestT = ls[46] as number
  let bestErr = evalYzErrSq(ls, lc, bestT)
  const steps = 8
  for (let i = 0; i <= steps; i++) {
    const t = (thetaMax * i) / steps
    const e = evalYzErrSq(ls, lc, t)
    if (e < bestErr) {
      bestErr = e
      bestT = t
    }
  }
  let lo = Math.max(0, bestT - thetaMax / steps)
  let hi = Math.min(thetaMax, bestT + thetaMax / steps)
  for (let it = 0; it < 10; it++) {
    const m1 = lo + (hi - lo) * 0.381966
    const m2 = hi - (hi - lo) * 0.381966
    if (evalYzErrSq(ls, lc, m1) < evalYzErrSq(ls, lc, m2)) hi = m2
    else lo = m1
  }
  ls[46] = (lo + hi) * 0.5
}

function writePureHingeXQuat(ctx: FbikRigContext, ws: FbikWorkspace, boneIdx: number): boolean {
  if (boneIdx < 0 || ctx.internal.lockedMask[boneIdx] === 1) return false
  const sc = ws.stepScratch
  let angleRad = sc[29] as number
  const lim = ctx.limitSpecs[boneIdx]
  if (lim) angleRad = clamp(angleRad, lim.minX * DEG_TO_RAD, lim.maxX * DEG_TO_RAD)
  const q4 = boneIdx * 4
  const bq = ctx.hierarchy.baseLocalQuats
  for (let k = 0; k < 4; k++) sc[21 + k] = bq[q4 + k] as number
  const half = angleRad * 0.5
  sc[25] = Math.sin(half)
  sc[26] = 0
  sc[27] = 0
  sc[28] = Math.cos(half)
  mulScratchQuats(sc, 21, 25)
  normVec(sc, 21, 4)
  for (let k = 0; k < 4; k++) ws.localPose.localQuat[q4 + k] = sc[21 + k] as number
  updateSubtreeFkFast(ctx, ws, boneIdx)
  return true
}

/** 执行 3 段柔弯肢体的精确解析求解，返回 true 表示已完成下段写入（无需覆盖 lowerIdx）。 */
export function solveFlexThreeBoneCore(
  ctx: FbikRigContext,
  ws: FbikWorkspace,
  resolveBend: () => void
): boolean {
  const lc = ws.internal.legCore
  const { fkWorkspace: fk, legScratch: ls, stepScratch: sc } = ws
  const wp = fk.worldPos
  const upperIdx = lc[0] as number
  const lowerIdx = lc[1] as number
  const flexIdx = lc[8] as number
  if (!writeFlexRestSegmentsToCore(ctx, ws, lc)) return false
  const la = ls[37] as number
  const u3 = upperIdx * 3
  let rawSq = 0
  for (let k = 0; k < 3; k++) {
    ls[9 + k] = ((wp[flexIdx * 3 + k] as number) - (wp[u3 + k] as number)) / (la > 1e-6 ? la : 1)
    rawSq += (ls[k] = (lc[5 + k] as number) - (wp[u3 + k] as number)) ** 2
  }
  const rawDist = Math.sqrt(rawSq)
  if (rawDist > 1e-7) {
    for (let k = 0; k < 3; k++) ls[k] = (ls[k] as number) / rawDist
  } else {
    for (let k = 0; k < 3; k++) {
      ls[k] = (wp[(lc[2] as number) * 3 + k] as number) - (wp[u3 + k] as number)
    }
    if (!normVec(ls, 0, 3)) return true
  }
  const hingeSign = resolveFlexHingeSign(ctx, lc)
  ls[47] = hingeSign
  ls[46] = rawDist
  const thetaMax = resolveFlexThetaMax(ctx, lc, hingeSign)
  solveFlexThetaExact(ls, lc, thetaMax)
  resolveBend()
  alignUpperToFlexPlane(ctx, ws, lc)
  refineThetaInClampedUpperPlane(ctx, ws, lc)
  const theta = ls[46] as number
  sc[29] = hingeSign * (lc[9] as number) * theta
  const flexWritten = writePureHingeXQuat(ctx, ws, flexIdx)
  if (!flexWritten) return false
  sc[29] = hingeSign * (lc[10] as number) * theta
  writePureHingeXQuat(ctx, ws, lowerIdx)
  return true
}
