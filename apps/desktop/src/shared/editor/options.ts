import type { BodyTypeId, ChannelSlot, PriceRank } from '../dto/editor'
import { findSubType } from '../editor-package'
import type { EditorEnv, EditorForm } from './form'
import { PRI, rankMode } from './visibility'

export type Option<T> = {
  value: T
  label: string
  disabled?: boolean
}

const PERSONA = 7
const MAIN_CITY_SUB = 23
const REALMS_SUB = 209
const VIP_SLOT = 7
const DOMAIN_TYPES: readonly number[] = [PRI.map, PRI.addon, PRI.texture]

/** 主类别：个性化不在工作台编辑；皮肤禁用时新建去掉皮肤；“我的山头”只留 1/2/3；新版可追加前置模组。 */
export function priTypeOptions(
  form: EditorForm,
  env: EditorEnv,
  prerequisiteLabel: string
): Option<number>[] {
  const creating = env.item === null
  const list = env.ctx.consts.priTypes
    .filter((p) => p.id !== PERSONA)
    .filter((p) => !(creating && env.ctx.user.skinForbidden && p.id === PRI.skin))
    .filter((p) => !form.domainServer || DOMAIN_TYPES.includes(p.id))
    .map((p) => ({ value: p.id, label: p.title }))
  const withPrerequisite =
    env.variant === 'new' &&
    !form.domainServer &&
    ((creating && env.ctx.user.prerequisiteSwitch) || env.item?.priType === PRI.prerequisite)
  return withPrerequisite ? [...list, { value: PRI.prerequisite, label: prerequisiteLabel }] : list
}

export function subTypeOptions(form: EditorForm, env: EditorEnv): Option<number>[] {
  const official = env.ctx.user.official
  return (env.ctx.consts.subTypes[String(form.priType)] ?? [])
    .filter((s) => !s.vipOnly || official)
    .filter((s) => !(form.priType === PRI.map && !official && s.id === MAIN_CITY_SUB))
    .map((s) => ({ value: s.id, label: s.title }))
}

/** 联机大厅不显示次类别：取配置中的第一个，不经过会员等筛选（与网页端一致）。 */
export const lobbySubType = (env: EditorEnv): number | null =>
  env.ctx.consts.subTypes[String(PRI.lobby)]?.[0]?.id ?? null

/** 次类别(新)：“我的山头”并入专区玩法，否则去掉 209。 */
export function modSecondOptions(form: EditorForm, env: EditorEnv): Option<number>[] {
  const { modSecondTypes, realmsOnlyTypes } = env.ctx.consts
  const list = form.domainServer ? [...modSecondTypes, ...realmsOnlyTypes] : modSecondTypes
  return list
    .filter((o) => form.domainServer || o.id !== REALMS_SUB)
    .map((o) => ({ value: o.id, label: o.title }))
}

export function effectOptions(
  form: EditorForm,
  env: EditorEnv
): { pri: Option<number>[]; sub: Option<number>[] } {
  const { priEffects, subEffects } = env.ctx.consts
  return {
    pri: priEffects.map((o) => ({ value: o.id, label: o.title })),
    sub: (subEffects[String(form.priEffect)] ?? []).map((o) => ({ value: o.id, label: o.title }))
  }
}

/** 图片槽位：子类别有专属槽位时只取其中列出的并按其顺序；非会员商品去掉会员角标图。 */
export function imageSlots(form: EditorForm, env: EditorEnv): ChannelSlot[] {
  const all = env.ctx.consts.channels
  const special =
    form.subType === null ? undefined : env.ctx.consts.specialChannels[String(form.subType)]
  const list = special?.length ? special.flatMap((id) => all.filter((c) => c.id === id)) : all
  return list.filter((c) => c.id !== VIP_SLOT)
}

const versionParts = (v: string) => v.split('.').map((n) => Number(n) || 0)

function versionAtLeast(v: string, min: string): boolean {
  const [a, b] = [versionParts(v), versionParts(min)]
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const d = (a[i] ?? 0) - (b[i] ?? 0)
    if (d !== 0) return d > 0
  }
  return true
}

export function modVersionOptions(env: EditorEnv): Option<string>[] {
  return env.ctx.modApiOptions
    .filter(
      (o) => versionAtLeast(o.version, '1.18') && env.ctx.consts.modVersions.includes(o.version)
    )
    .map((o) => ({ value: o.version, label: o.label }))
}

export function bodyTypeOptions(form: EditorForm, env: EditorEnv): Option<BodyTypeId>[] {
  const sub = findSubType(env.ctx.consts, form.priType, form.subType)
  return (sub?.bodyTypes ?? []).map((o) => ({ value: o.id, label: o.title }))
}

/** 档位按价格升序编号；值是档位在配置中的原始下标（平台的 price_rank）。 */
export function rankOptions(env: EditorEnv): { value: number; order: number; price: number }[] {
  return env.ctx.priceRanks
    .map((r, index) => ({ value: index, price: r.price }))
    .sort((a, b) => a.price - b.price)
    .map((r, i) => ({ ...r, order: i + 1 }))
}

export const selectedRank = (env: EditorEnv, rank: number): PriceRank | undefined =>
  env.ctx.priceRanks[rank]

/** 折扣下限与是否允许折扣：档位模式的钻石取所选档位，否则不限。 */
export function discountBounds(
  form: EditorForm,
  env: EditorEnv
): { allowed: boolean; min: number } {
  if (!(rankMode(env) && form.priceType === 'diamond')) return { allowed: true, min: 1 }
  const rank = selectedRank(env, form.priceRank)
  if (!rank) return { allowed: false, min: 1 }
  return { allowed: rank.canDiscount, min: Math.max(1, rank.minDiscount) }
}
