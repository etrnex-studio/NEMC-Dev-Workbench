/** 次级弹簧模拟前的骨骼链拓扑解析、刚体深度隔离、姿态合成与方向计算辅助。 */
import { evaluateClipPose } from '../animation'
import {
  findBoneNode,
  type AnimationClip,
  type BoneGroupNode,
  type CubeNode,
  type EulerOrder,
  type LocatorNode,
  type Mat4Tuple,
  type SceneDocument,
  type StanceBasePoseConfig,
  type Vec3,
  type Vec4
} from '../ir'
import type { RigSecondarySpringChain } from '../ir/rig'
import {
  eulerFromQuat,
  mat4Identity,
  quatFromEuler,
  quatMultiply,
  quatNormalize,
  quatRotateVec3,
  vec3Add,
  vec3Cross,
  vec3Dot,
  vec3Length,
  vec3Normalize,
  vec3Scale,
  vec3Sub,
  type FkBonePoseInput,
  type FkBoneTransform
} from '../math'
import { composePoseWithStance } from '../rig'

export interface SpringBoneMeta {
  readonly node: BoneGroupNode
  readonly localAxis: Vec3
  readonly length: number
}

export interface MutableSpringState {
  tipPos: Vec3
  tipVel: Vec3
  prevDeg: Vec3 | null
}

export interface CollectSpringChainBonesOptions {
  readonly maxDepth?: number
  readonly excludeBones?: readonly string[]
}

const ANCHOR_BONE_PAT = /(?:tip|mid|locator)$/i

function countDirectCubes(doc: SceneDocument, node: BoneGroupNode): number {
  let count = 0
  for (const cid of node.children) {
    if ((doc.nodes[cid] as CubeNode | undefined)?.kind === 'cube') count += 1
  }
  return count
}

function isZeroCubeAnchorBone(doc: SceneDocument, node: BoneGroupNode): boolean {
  return countDirectCubes(doc, node) === 0 && ANCHOR_BONE_PAT.test(node.name)
}

function collectChildLayer(opts: {
  readonly doc: SceneDocument
  readonly cur: BoneGroupNode
  readonly nextDepth: number
  readonly visited: Set<string>
  readonly excludeLower: ReadonlySet<string>
  readonly out: string[]
  readonly queue: { readonly node: BoneGroupNode; readonly depth: number }[]
}): void {
  for (const cid of opts.cur.children) {
    if (opts.visited.has(cid)) continue
    opts.visited.add(cid)
    const child = opts.doc.nodes[cid]
    if (child?.kind !== 'group') continue
    if (opts.excludeLower.has(child.name.toLowerCase())) continue
    if (!isZeroCubeAnchorBone(opts.doc, child)) opts.out.push(child.name)
    opts.queue.push({ node: child, depth: opts.nextDepth })
  }
}

/** 按最大层数（含根骨）收集次级弹簧骨骼列表，跳过排除项与无几何体定位锚点骨。 */
export function collectSpringChainBoneNames(
  doc: SceneDocument,
  root: BoneGroupNode,
  opts: CollectSpringChainBonesOptions = {}
): string[] {
  const maxDepth = Math.max(1, Math.floor(opts.maxDepth ?? 1))
  const excludeLower = new Set((opts.excludeBones ?? []).map((n) => n.toLowerCase()))
  if (excludeLower.has(root.name.toLowerCase())) return []
  const out: string[] = [root.name]
  const visited = new Set<string>([root.id])
  const queue: { readonly node: BoneGroupNode; readonly depth: number }[] = [
    { node: root, depth: 1 }
  ]
  while (queue.length > 0) {
    const cur = queue.shift()
    if (!cur || cur.depth >= maxDepth) continue
    collectChildLayer({
      doc,
      cur: cur.node,
      nextDepth: cur.depth + 1,
      visited,
      excludeLower,
      out,
      queue
    })
  }
  return out
}

function findFk(
  fkMap: ReadonlyMap<string, FkBoneTransform>,
  name: string
): FkBoneTransform | undefined {
  const lower = name.toLowerCase()
  for (const entry of fkMap.values()) {
    if (entry.boneName.toLowerCase() === lower) return entry
  }
  return undefined
}

export function findPoseLower(
  poses: ReadonlyMap<string, FkBonePoseInput>,
  name: string
): FkBonePoseInput | undefined {
  const direct = poses.get(name)
  if (direct) return direct
  const lower = name.toLowerCase()
  for (const [k, v] of poses.entries()) {
    if (k.toLowerCase() === lower) return v
  }
  return undefined
}

function inferLeafDirection(doc: SceneDocument, node: BoneGroupNode): Vec3 {
  let [sumX, sumY, sumZ, count] = [0, 0, 0, 0]
  for (const cid of node.children) {
    const child = doc.nodes[cid] as CubeNode | undefined
    if (child?.kind !== 'cube') continue
    sumX += (child.from[0] + child.to[0]) * 0.5 - node.origin[0]
    sumY += (child.from[1] + child.to[1]) * 0.5 - node.origin[1]
    sumZ += (child.from[2] + child.to[2]) * 0.5 - node.origin[2]
    count += 1
  }
  if (count === 0) return [0, -4, 0]
  const avg: Vec3 = [sumX / count, sumY / count, sumZ / count]
  return vec3Length(avg) > 0.25 ? avg : [0, -4, 0]
}

function inferAnchorChildDirection(doc: SceneDocument, node: BoneGroupNode): Vec3 | null {
  for (const cid of node.children) {
    const child = doc.nodes[cid] as BoneGroupNode | LocatorNode | undefined
    if (!child || (child.kind !== 'group' && child.kind !== 'locator')) continue
    if (!ANCHOR_BONE_PAT.test(child.name)) continue
    const pos = child.kind === 'group' ? child.origin : child.position
    const delta = vec3Sub(pos, node.origin)
    if (vec3Length(delta) > 0.25) return delta
  }
  return null
}

function averageChildOffset(node: BoneGroupNode, children: readonly BoneGroupNode[]): Vec3 {
  if (children.length === 1 && children[0]) {
    return vec3Sub(children[0].origin, node.origin)
  }
  let [sx, sy, sz] = [0, 0, 0]
  for (const ch of children) {
    sx += ch.origin[0] - node.origin[0]
    sy += ch.origin[1] - node.origin[1]
    sz += ch.origin[2] - node.origin[2]
  }
  const avg: Vec3 = [sx / children.length, sy / children.length, sz / children.length]
  if (vec3Length(avg) > 1e-4) return avg
  return children[0] ? vec3Sub(children[0].origin, node.origin) : [0, -4, 0]
}

function sortNodesTopologically(nodes: readonly BoneGroupNode[]): BoneGroupNode[] {
  const byId = new Map<string, BoneGroupNode>()
  for (const n of nodes) byId.set(n.id, n)
  const out: BoneGroupNode[] = []
  const visited = new Set<string>()
  const visit = (n: BoneGroupNode): void => {
    if (visited.has(n.id)) return
    visited.add(n.id)
    const parent = n.parentId ? byId.get(n.parentId) : undefined
    if (parent) visit(parent)
    out.push(n)
  }
  for (const n of nodes) visit(n)
  return out
}

/** 解析次级弹簧链各骨骼的本地静止轴向与等效摆臂长度（按真实父子拓扑处理分支树与定位锚点）。 */
export function resolveChainMeta(
  doc: SceneDocument,
  chain: RigSecondarySpringChain
): SpringBoneMeta[] {
  const rawNodes: BoneGroupNode[] = []
  const seen = new Set<string>()
  for (const name of chain.boneNames) {
    const found = findBoneNode(doc, name)
    if (found && !seen.has(found.id)) {
      seen.add(found.id)
      rawNodes.push(found)
    }
  }
  const nodes = sortNodesTopologically(rawNodes)
  const childrenByParent = new Map<string, BoneGroupNode[]>()
  for (const n of nodes) {
    if (!n.parentId || !seen.has(n.parentId)) continue
    const list = childrenByParent.get(n.parentId) ?? []
    list.push(n)
    childrenByParent.set(n.parentId, list)
  }
  return nodes.map((node) => {
    const directChildren = childrenByParent.get(node.id)
    const rawVec =
      directChildren && directChildren.length > 0
        ? averageChildOffset(node, directChildren)
        : (inferAnchorChildDirection(doc, node) ?? inferLeafDirection(doc, node))
    const length = Math.max(1, vec3Length(rawVec))
    const localAxis = vec3Length(rawVec) > 1e-4 ? vec3Normalize(rawVec) : ([0, -1, 0] as Vec3)
    return { node, localAxis, length }
  })
}

export function quatFromTwoVectors(u: Vec3, v: Vec3): Vec4 {
  const nu = vec3Normalize(u)
  const nv = vec3Normalize(v)
  const dot = vec3Dot(nu, nv)
  if (dot > 0.999999) return [0, 0, 0, 1]
  if (dot < -0.999999) {
    const ortho = Math.abs(nu[0]) < 0.9 ? ([1, 0, 0] as Vec3) : ([0, 1, 0] as Vec3)
    const ax = vec3Normalize(vec3Cross(nu, ortho))
    return [ax[0], ax[1], ax[2], 0]
  }
  const c = vec3Cross(nu, nv)
  return quatNormalize([c[0], c[1], c[2], 1 + dot])
}

export function clampDirectionCone(
  restDir: Vec3,
  dir: Vec3,
  maxAngleRad: number
): { readonly dir: Vec3; readonly clamped: boolean } {
  const cosAng = Math.max(-1, Math.min(1, vec3Dot(restDir, dir)))
  if (Math.acos(cosAng) <= maxAngleRad) return { dir, clamped: false }
  const perp = vec3Sub(dir, vec3Scale(restDir, cosAng))
  const pLen = vec3Length(perp)
  if (pLen <= 1e-8) return { dir: restDir, clamped: true }
  const scale = Math.sin(maxAngleRad) / pLen
  return {
    dir: vec3Normalize(vec3Add(vec3Scale(restDir, Math.cos(maxAngleRad)), vec3Scale(perp, scale))),
    clamped: true
  }
}

function resolvePoseQuat(pose: FkBonePoseInput, order: EulerOrder): Vec4 | null {
  if (pose.rotationQuat) return pose.rotationQuat
  return pose.rotationDeg ? quatFromEuler(pose.rotationDeg, order) : null
}

function composeOptionalQuat(
  base: FkBonePoseInput,
  anim: FkBonePoseInput,
  order: EulerOrder
): Vec4 | undefined {
  const qBase = resolvePoseQuat(base, order)
  const qAnim = resolvePoseQuat(anim, order)
  if (qBase && qAnim) return quatNormalize(quatMultiply(qBase, qAnim))
  return qAnim ?? qBase ?? undefined
}

function composeBaseAndAnimPose(
  base: FkBonePoseInput,
  anim: FkBonePoseInput | undefined,
  order: EulerOrder
): FkBonePoseInput {
  if (!anim) return base
  const position =
    base.position && anim.position
      ? vec3Add(base.position, anim.position)
      : (anim.position ?? base.position)
  const rotationQuat = composeOptionalQuat(base, anim, order)
  const rotationDeg = rotationQuat ? eulerFromQuat(rotationQuat, order) : undefined
  const scale = anim.scale ?? base.scale
  return {
    ...(position ? { position } : {}),
    ...(rotationDeg ? { rotationDeg } : {}),
    ...(rotationQuat ? { rotationQuat } : {}),
    ...(scale ? { scale } : {})
  }
}

/** 合成基线姿态、战斗站姿与动画片段求值姿态。 */
function appendChainKeyframeTimes(
  out: number[],
  opts: {
    readonly clip: AnimationClip
    readonly chain: RigSecondarySpringChain
    readonly rangeStart: number
    readonly rangeEnd: number
  }
): void {
  const chainLower = new Set(opts.chain.boneNames.map((n) => n.toLowerCase()))
  for (const tr of opts.clip.tracks) {
    if (!chainLower.has(tr.boneName.toLowerCase())) continue
    for (const kf of tr.keyframes) {
      if (kf.time > opts.rangeStart + 1e-5 && kf.time < opts.rangeEnd - 1e-5) {
        out.push(Number(kf.time.toFixed(6)))
      }
    }
  }
}

/** 合并均匀采样栅格与目标链既有关键帧时间戳，保证叠加模式下爆发尖峰帧不被削平。 */
export function buildSpringSampleTimes(opts: {
  readonly clip: AnimationClip
  readonly chain: RigSecondarySpringChain
  readonly rangeStart: number
  readonly rangeEnd: number
  readonly duration: number
  readonly stepCount: number
  readonly includeChainKeyframes: boolean
}): number[] {
  const raw: number[] = []
  for (let i = 0; i <= opts.stepCount; i++) {
    raw.push(
      i === opts.stepCount
        ? opts.rangeEnd
        : Number((opts.rangeStart + (i * opts.duration) / opts.stepCount).toFixed(6))
    )
  }
  if (opts.includeChainKeyframes) appendChainKeyframeTimes(raw, opts)
  raw.sort((a, b) => a - b)
  const deduped: number[] = []
  for (const t of raw) {
    if (deduped.length === 0 || t - (deduped[deduped.length - 1] ?? -Infinity) > 1e-5) {
      deduped.push(t)
    }
  }
  return deduped
}

export function buildCombinedPoses(opts: {
  readonly clip: AnimationClip
  readonly t: number
  readonly doc: SceneDocument
  readonly basePoses?: ReadonlyMap<string, FkBonePoseInput>
  readonly stanceBasePose?: StanceBasePoseConfig
  readonly order: EulerOrder
}): Map<string, FkBonePoseInput> {
  const poses = new Map<string, FkBonePoseInput>()
  const evalPoses = evaluateClipPose(opts.clip, opts.t, { doc: opts.doc, eulerOrder: opts.order })
  const lowerToKey = new Map<string, string>()
  for (const [k, v] of evalPoses.entries()) {
    poses.set(k, v)
    lowerToKey.set(k.toLowerCase(), k)
  }
  if (opts.stanceBasePose?.enabled) {
    composePoseWithStance(poses, opts.stanceBasePose, { doc: opts.doc, eulerOrder: opts.order })
    for (const k of poses.keys()) lowerToKey.set(k.toLowerCase(), k)
  }
  if (opts.basePoses) {
    for (const [k, baseVal] of opts.basePoses.entries()) {
      const key = lowerToKey.get(k.toLowerCase()) ?? k
      poses.set(key, composeBaseAndAnimPose(baseVal, poses.get(key), opts.order))
    }
  }
  return poses
}

export function initSpringStates(
  metas: readonly SpringBoneMeta[],
  fkMap: ReadonlyMap<string, FkBoneTransform>
): MutableSpringState[] {
  return metas.map((m) => {
    const fk = findFk(fkMap, m.node.name)
    const origin = fk?.worldPos ?? m.node.origin
    const dir = vec3Normalize(quatRotateVec3(fk?.worldQuat ?? [0, 0, 0, 1], m.localAxis))
    return { tipPos: vec3Add(origin, vec3Scale(dir, m.length)), tipVel: [0, 0, 0], prevDeg: null }
  })
}

export function resolveRootParentFrame(
  doc: SceneDocument,
  fkMap: ReadonlyMap<string, FkBoneTransform>,
  opts: { readonly firstNode: BoneGroupNode | undefined; readonly fallbackName: string }
): { readonly mat: Mat4Tuple; readonly quat: Vec4; readonly origin: Vec3 } {
  const parentNode = opts.firstNode?.parentId ? doc.nodes[opts.firstNode.parentId] : undefined
  const parentName = parentNode?.kind === 'group' ? parentNode.name : opts.fallbackName
  const fk = findFk(fkMap, parentName)
  return {
    mat: fk?.worldMat ?? mat4Identity(),
    quat: fk?.worldQuat ?? [0, 0, 0, 1],
    origin: parentNode?.kind === 'group' ? parentNode.origin : [0, 0, 0]
  }
}
