/** 骨架 Sidecar 元数据增量补丁校验与合并（lockedBones / flexSplitWeights / spineWeights）。 */
import {
  inferRigPhysicsMeta,
  validateRigPhysicsMeta,
  type RigIkChain,
  type RigPhysicsMeta
} from '@workbench/mc-model-anim-engine'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { AnimRigConfigInput } from '../../../../shared/dto/studio-editor'
import type { ResolvedModelAnimContext } from '../model-anim'

const CHAIN_ID_ALIAS: Readonly<Record<string, string>> = {
  arm_l: 'left_arm',
  arm_r: 'right_arm',
  leg_l: 'left_leg',
  leg_r: 'right_leg'
}

function patchFlexSplitChains(
  ikChains: readonly RigIkChain[],
  overrides: NonNullable<NonNullable<AnimRigConfigInput['rigPatch']>['flexSplitOverrides']>
): Result<readonly RigIkChain[]> {
  const next = [...ikChains]
  for (const ov of overrides) {
    const key = CHAIN_ID_ALIAS[ov.chainId.toLowerCase()] ?? ov.chainId.toLowerCase()
    const idx = next.findIndex((c) => c.id.toLowerCase() === key)
    if (idx < 0) {
      return fail('invalid', `未找到 IK 链：${ov.chainId}`, { code: 'invalid_request' })
    }
    const [w0, w1] = ov.weights
    const sum = w0 + w1
    if (!Number.isFinite(w0) || !Number.isFinite(w1) || w0 < 0 || w1 < 0 || sum <= 0) {
      return fail('invalid', `IK 链 ${ov.chainId} 的 flexSplitWeights 无效`, {
        code: 'invalid_request'
      })
    }
    const cur = next[idx] as RigIkChain
    next[idx] = { ...cur, flexSplitWeights: [w0 / sum, w1 / sum] }
  }
  return ok(next)
}

function normalizePatchLockedBones(
  rawList: readonly string[],
  byLower: ReadonlyMap<string, string>
): readonly string[] {
  const seen = new Set<string>()
  const cleaned: string[] = []
  for (const raw of rawList) {
    const trimmed = raw.trim()
    const name = byLower.get(trimmed.toLowerCase()) ?? trimmed
    if (!name || seen.has(name.toLowerCase())) continue
    seen.add(name.toLowerCase())
    cleaned.push(name)
  }
  return cleaned
}

function resolvePatchedSpineWeights(
  rawWeights: readonly number[],
  spineChain: readonly string[] | undefined
): Result<readonly number[]> {
  const sum = rawWeights.reduce((acc, w) => acc + w, 0)
  const invalidItem = rawWeights.some((w) => !Number.isFinite(w) || w < 0 || w > 1)
  const lenMismatch = Boolean(
    spineChain && spineChain.length > 0 && spineChain.length !== rawWeights.length
  )
  if (rawWeights.length === 0 || sum <= 0 || invalidItem || lenMismatch) {
    return fail('invalid', 'spineWeights 长度或取值范围无效', { code: 'invalid_request' })
  }
  return ok(rawWeights.map((w) => w / sum))
}

function buildDocBoneLowerMap(v: ResolvedModelAnimContext): Map<string, string> {
  const byLower = new Map<string, string>()
  for (const n of Object.values(v.doc.nodes)) {
    if (n.kind === 'group') byLower.set(n.name.toLowerCase(), n.name)
  }
  return byLower
}

function patchSpineMeta(
  v: ResolvedModelAnimContext,
  rawWeights: readonly number[] | undefined
): Result<{ readonly spineChain?: readonly string[]; readonly spineWeights?: readonly number[] }> {
  const base = v.rawSidecar.rigMeta
  if (rawWeights === undefined) {
    return ok({
      ...(base.spineChain !== undefined ? { spineChain: base.spineChain } : {}),
      ...(base.spineWeights !== undefined ? { spineWeights: base.spineWeights } : {})
    })
  }
  const spineChain = base.spineChain ?? inferRigPhysicsMeta(v.rawDoc).spineChain
  const wRes = resolvePatchedSpineWeights(rawWeights, spineChain)
  if (!isOk(wRes)) return wRes
  return ok({
    ...(spineChain !== undefined ? { spineChain } : {}),
    spineWeights: wRes.value
  })
}

/** 将 set_rig_meta 的 rigPatch 归一化并校验合并到当前 RigPhysicsMeta。 */
export function applyRigMetaPatch(
  v: ResolvedModelAnimContext,
  patch: NonNullable<AnimRigConfigInput['rigPatch']>
): Result<RigPhysicsMeta> {
  const base = v.rawSidecar.rigMeta
  const lockedBones =
    patch.lockedBones !== undefined
      ? normalizePatchLockedBones(patch.lockedBones, buildDocBoneLowerMap(v))
      : base.lockedBones
  const chainRes = patch.flexSplitOverrides
    ? patchFlexSplitChains(base.ikChains, patch.flexSplitOverrides)
    : ok(base.ikChains)
  if (!isOk(chainRes)) return chainRes
  const spineRes = patchSpineMeta(v, patch.spineWeights)
  if (!isOk(spineRes)) return spineRes
  const candidate: RigPhysicsMeta = {
    ...base,
    ikChains: chainRes.value,
    ...(lockedBones !== undefined ? { lockedBones } : {}),
    ...spineRes.value
  }
  const checked = validateRigPhysicsMeta(candidate)
  if (!checked.valid) {
    return fail('invalid', `rigPatch 校验失败：${checked.errors.join('; ')}`, {
      code: 'invalid_request'
    })
  }
  return ok(checked.value)
}
