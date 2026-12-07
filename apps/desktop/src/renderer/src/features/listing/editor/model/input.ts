import type { EditorFormInput, MediaRef, ResourceRef } from '../../../../../../shared/dto/editor'
import type { EditorEnv, EditorForm } from './form'
import { lobbyInput } from './lobby'
import { imageSlots } from './options'
import { hasChannelPrice, isPaid } from './price'
import { PRI, type Visibility } from './visibility'

const show = <T>(visible: boolean, value: T): T | null => (visible ? value : null)
const json = (value: unknown) => JSON.stringify(value)

function membership(f: EditorForm, v: Visibility) {
  return {
    domainServer: show(v.domain, f.domainServer),
    removeDomainReason: f.removeDomainReason.trim(),
    collection: show(
      v.collection,
      f.inCollection && f.collection ? f.collection : (false as const)
    ),
    officialItem: show(v.officialItem, f.officialItem),
    joint: show(
      v.joint && f.jointActivity !== null,
      f.jointActivity ? { name: f.jointName, tags: [...f.jointTags] } : (false as const)
    )
  }
}

function basics(f: EditorForm, env: EditorEnv, v: Visibility) {
  const tagsChanged = env.item === null || json(f.tags) !== json(env.item.tags)
  return {
    variant: env.variant,
    name: f.name.trim(),
    ...membership(f, v),
    // 前置模组强制为原创
    original: f.original === true || f.priType === PRI.prerequisite,
    proof: f.proof.ref,
    // 编辑时标签未改动则不提交
    tags: v.tags && tagsChanged ? [...f.tags] : null,
    prerequisiteId: v.prerequisite
      ? (f.prerequisite?.id ?? null)
      : (env.item?.prerequisite?.id ?? null),
    activityDesc: f.activityDesc,
    syncPc: show(v.syncPc, f.syncPc)
  }
}

function pricing(f: EditorForm, env: EditorEnv) {
  return {
    priceType: f.priceType,
    price: f.price,
    priceRank: f.priceRank,
    channelPrice: hasChannelPrice(f, env)
      ? { price: f.channelPrice, rank: f.channelPriceRank }
      : null,
    discounts: isPaid(f.priceType) ? [...f.discounts] : []
  }
}

function content(f: EditorForm, env: EditorEnv, v: Visibility) {
  const infoChanged = env.item === null || f.info !== env.item.info
  return {
    info: infoChanged ? f.info : null,
    // 已有组件的攻略即时生效，不随保存提交
    guides:
      v.guide && env.item === null
        ? f.guides.map((g) => ({ tempId: g.id, title: g.title, html: g.html ?? '' }))
        : [],
    updateSummary: f.updateSummary,
    weakOffline: show(v.online, { enabled: f.weakOffline, reason: f.weakOfflineReason.trim() })
  }
}

// 联机大厅不显示次类别，仍提交自动选好的那个（商业化时由保存整理删掉）
const sendsSubType = (f: EditorForm, v: Visibility): boolean => v.subType || f.priType === PRI.lobby

function category(f: EditorForm, v: Visibility) {
  return {
    priType: f.priType ?? 0,
    subType: show(sendsSubType(f, v), f.subType),
    modSecondType: show(v.modSecond, f.modSecondType),
    effects:
      v.effects && f.priEffect !== null && f.subEffect !== null
        ? { pri: f.priEffect, sub: f.subEffect }
        : null,
    labels: v.labels ? [...f.labels] : [],
    rarity: show(v.rarity, f.rarity),
    playPlan: show(
      v.playPlan,
      f.playPlan && f.playPlanMonths !== null ? { months: f.playPlanMonths } : (false as const)
    ),
    ea: show(v.ea, f.ea),
    mountCall: show(v.mountCall, f.mountCall),
    modVersion: show(v.modVersion, f.modVersion),
    bodyType: show(v.bodyType, f.bodyType),
    lobby: lobbyInput(f, v)
  }
}

function media(f: EditorForm, env: EditorEnv, v: Visibility) {
  const pack = f.pack
  const resources: ResourceRef[] =
    pack && v.pack && !(v.ea && f.ea)
      ? [
          pack.ref.kind === 'keep'
            ? { kind: 'keep', id: pack.ref.id, addVersion: pack.addVersion }
            : { kind: 'upload', uploadId: pack.ref.uploadId, addVersion: pack.addVersion }
        ]
      : []
  const channels: Record<string, MediaRef> = v.images
    ? Object.fromEntries(
        imageSlots(f, env).map((s) => [String(s.id), f.channels[String(s.id)]?.ref ?? null])
      )
    : {}
  return {
    resources,
    channels,
    banner: v.banner ? f.banner.ref : ({ kind: 'keep' } as const),
    video: v.video ? { video: f.video.ref, cover: f.cover.ref } : null
  }
}

/** 表单状态 → 保存请求；界面没有显示的字段以 null 表示保留原值。 */
export function toFormInput(form: EditorForm, env: EditorEnv, v: Visibility): EditorFormInput {
  return {
    ...basics(form, env, v),
    ...pricing(form, env),
    ...content(form, env, v),
    ...category(form, v),
    ...media(form, env, v)
  }
}
