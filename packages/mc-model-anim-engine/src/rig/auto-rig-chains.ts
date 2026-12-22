/** Auto-Rig IK 链构建、3 段柔弯过渡骨识别、多段脊柱汇总与默认权重分配。 */
import type {
  BoneGroupNode,
  RigBoneRole,
  RigIkChain,
  RigJointLimit,
  RigSkeletonKind,
  SceneDocument,
  SceneNodeId,
  Vec3
} from '../ir'

export const DEFAULT_FLEX_SPLIT_WEIGHTS: readonly [number, number] = [0.45, 0.55]
const FLEX_ELBOW_LIMIT: RigJointLimit = {
  min: [0, 0, 0],
  max: [120, 0, 0],
  stiffness: 0.7
}
const FLEX_KNEE_LIMIT: RigJointLimit = {
  min: [-120, 0, 0],
  max: [0, 0, 0],
  stiffness: 0.7
}

type ChainSpecTuple = readonly [string, string, RigBoneRole, RigBoneRole, RigBoneRole, Vec3]

/** 按脊柱段数返回默认归一化分摊权重（3 段 [0.30,0.35,0.35]，2 段 [0.45,0.55]）。 */
export function defaultSpineWeightsForCount(count: number): readonly number[] {
  if (count <= 1) return count === 1 ? [1] : []
  if (count === 2) return [0.45, 0.55]
  if (count === 3) return [0.3, 0.35, 0.35]
  const w = 1 / count
  return Array.from({ length: count }, () => w)
}

function findGroupByName(doc: SceneDocument, name: string): BoneGroupNode | undefined {
  const lower = name.toLowerCase()
  for (const node of Object.values(doc.nodes)) {
    if (node.kind === 'group' && node.name.toLowerCase() === lower) return node
  }
  return undefined
}

/** 检测 2-Bone 链 [upper, lower] 之间是否存在 custom 过渡柔弯骨（如 Elbow / Knee）。 */
export function findFlexSplitBone(
  doc: SceneDocument,
  roles: Readonly<Record<string, RigBoneRole>>,
  pair: readonly [string, string]
): string | undefined {
  const upperNode = findGroupByName(doc, pair[0])
  const lowerNode = findGroupByName(doc, pair[1])
  if (!upperNode || !lowerNode || !lowerNode.parentId) return undefined
  const mid = doc.nodes[lowerNode.parentId]
  if (mid?.kind !== 'group' || mid.parentId !== upperNode.id) return undefined
  return roles[mid.name] === 'custom' ? mid.name : undefined
}

function findRoleBone(
  roles: Readonly<Record<string, RigBoneRole>>,
  role: RigBoneRole
): string | undefined {
  for (const [name, r] of Object.entries(roles)) {
    if (r === role) return name
  }
  return undefined
}

function buildCustomChains(doc: SceneDocument): RigIkChain[] {
  const chains: RigIkChain[] = []
  for (const node of Object.values(doc.nodes)) {
    if (node.kind !== 'group' || chains.length >= 4) continue
    const child = node.children
      .map((cid) => doc.nodes[cid])
      .find((c): c is BoneGroupNode => c?.kind === 'group')
    if (!child) continue
    const grand = child.children
      .map((cid) => doc.nodes[cid])
      .find((c): c is BoneGroupNode => c?.kind === 'group')
    chains.push({
      id: `chain_${chains.length}`,
      name: node.name,
      bones: grand ? [node.name, child.name] : [node.name],
      effector: grand ? grand.name : child.name,
      poleVector: [0, 0, 1]
    })
  }
  return chains
}

function buildSingleLimbChain(
  doc: SceneDocument,
  roles: Readonly<Record<string, RigBoneRole>>,
  spec: ChainSpecTuple
): RigIkChain | null {
  const [id, name, up, low, tip, poleVector] = spec
  const upper = findRoleBone(roles, up)
  if (!upper) return null
  const lower = findRoleBone(roles, low)
  const tipBone = findRoleBone(roles, tip)
  const flexSplitBone = lower ? findFlexSplitBone(doc, roles, [upper, lower]) : undefined
  return {
    id,
    name,
    bones: lower ? [upper, lower] : [upper],
    effector: tipBone ?? lower ?? upper,
    poleVector,
    ...(flexSplitBone ? { flexSplitBone, flexSplitWeights: DEFAULT_FLEX_SPLIT_WEIGHTS } : {})
  }
}

/** 构建人形/四足/自定义骨架的 IK 链列表，并自动识别 3 段柔弯过渡骨与默认分角权重。 */
export function buildIkChains(
  doc: SceneDocument,
  roles: Readonly<Record<string, RigBoneRole>>,
  kind: RigSkeletonKind
): RigIkChain[] {
  if (kind === 'custom') return buildCustomChains(doc)
  const q = kind === 'quadruped'
  const specs: readonly ChainSpecTuple[] = [
    ['left_arm', q ? 'Front Left Leg' : 'Left Arm', 'arm_l', 'forearm_l', 'hand_l', [0, 0, 1]],
    ['right_arm', q ? 'Front Right Leg' : 'Right Arm', 'arm_r', 'forearm_r', 'hand_r', [0, 0, 1]],
    ['left_leg', q ? 'Back Left Leg' : 'Left Leg', 'thigh_l', 'shin_l', 'foot_l', [0, 0, -1]],
    ['right_leg', q ? 'Back Right Leg' : 'Right Leg', 'thigh_r', 'shin_r', 'foot_r', [0, 0, -1]]
  ]
  const chains: RigIkChain[] = []
  for (const spec of specs) {
    const ch = buildSingleLimbChain(doc, roles, spec)
    if (ch) chains.push(ch)
  }
  return chains
}

/** 为 IK 链识别出的 3 段柔弯过渡骨写入纯单轴 X 铰链限位（不覆盖已有自定义限位）。 */
export function applyFlexSplitLimits(
  ikChains: readonly RigIkChain[],
  roles: Readonly<Record<string, RigBoneRole>>,
  jointLimits: Record<string, RigJointLimit>
): void {
  for (const chain of ikChains) {
    if (!chain.flexSplitBone || jointLimits[chain.flexSplitBone]) continue
    const upperRole = roles[chain.bones[0] ?? '']
    const isArm = chain.id.includes('arm') || upperRole === 'arm_l' || upperRole === 'arm_r'
    jointLimits[chain.flexSplitBone] = isArm ? FLEX_ELBOW_LIMIT : FLEX_KNEE_LIMIT
  }
}

function isDescendantOf(doc: SceneDocument, nodeId: SceneNodeId, ancestorId: SceneNodeId): boolean {
  let cur: SceneNodeId | null = doc.nodes[nodeId]?.parentId ?? null
  let guard = 0
  while (cur && guard < 128) {
    if (cur === ancestorId) return true
    cur = doc.nodes[cur]?.parentId ?? null
    guard += 1
  }
  return false
}

/** 当存在 torsoMid/torsoUpper/chest 且双腿不挂在 waist 子树下时，将 waist 归类为 spine。 */
export function refineWaistTorsoRole(doc: SceneDocument, roles: Record<string, RigBoneRole>): void {
  const hasUpperTorso = Object.values(roles).some((r) => r === 'chest' || r === 'spine')
  if (!hasUpperTorso) return
  const legIds: SceneNodeId[] = []
  for (const node of Object.values(doc.nodes)) {
    if (node.kind !== 'group') continue
    const r = roles[node.name]
    if (r === 'thigh_l' || r === 'thigh_r') legIds.push(node.id)
  }
  for (const node of Object.values(doc.nodes)) {
    if (node.kind !== 'group' || roles[node.name] !== 'pelvis') continue
    if (!/waist/i.test(node.name)) continue
    if (!legIds.some((legId) => isDescendantOf(doc, legId, node.id))) {
      roles[node.name] = 'spine'
    }
  }
}

function computeBoneDepth(doc: SceneDocument, nodeId: SceneNodeId): number {
  let depth = 0
  let cur: SceneNodeId | null = doc.nodes[nodeId]?.parentId ?? null
  while (cur && depth < 128) {
    depth += 1
    cur = doc.nodes[cur]?.parentId ?? null
  }
  return depth
}

/** 按父子层级自下而上汇总全部 spine/chest 骨骼生成多段躯干链与默认权重。 */
export function buildSpineChainMeta(
  doc: SceneDocument,
  worldPosById: ReadonlyMap<SceneNodeId, Vec3>,
  roles: Readonly<Record<string, RigBoneRole>>
): { readonly spineChain?: readonly string[]; readonly spineWeights?: readonly number[] } {
  const entries: { readonly name: string; readonly depth: number; readonly y: number }[] = []
  for (const node of Object.values(doc.nodes)) {
    if (node.kind !== 'group') continue
    const role = roles[node.name]
    if (role !== 'spine' && role !== 'chest') continue
    const wp = worldPosById.get(node.id) ?? node.origin
    entries.push({ name: node.name, depth: computeBoneDepth(doc, node.id), y: wp[1] })
  }
  if (entries.length < 2) return {}
  entries.sort((a, b) => a.depth - b.depth || a.y - b.y)
  const spineChain = entries.slice(0, 8).map((e) => e.name)
  return { spineChain, spineWeights: defaultSpineWeightsForCount(spineChain.length) }
}
