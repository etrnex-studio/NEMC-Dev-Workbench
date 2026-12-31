import type { EditorEnv, EditorForm } from './form'
import { bodyTypeOptions, imageSlots } from './options'
import { packageMismatch } from './package'
import { hasChannelPrice } from './price'
import { richEmpty, richLength } from './rich-length'
import { PRI, rankMode, type Visibility } from './visibility'

const SECTIONS = [
  'basic',
  'price',
  'detail',
  'guide',
  'summary',
  'online',
  'resource',
  'images',
  'video'
] as const
export type SectionId = (typeof SECTIONS)[number]

/** 一条校验问题：field 用于在字段旁显示，key 为文案键（params 填入其中）；toast 为真时直接提示这条文案。 */
export interface Issue {
  readonly field: string
  readonly section: SectionId
  readonly key: string
  readonly params?: Readonly<Record<string, string>>
  readonly toast?: boolean
}

export const INFO_LIMIT = 1000
export const GUIDE_LIMIT = 1500
export const GUIDE_IMAGE_LIMIT = 5
export const TAG_LIMIT = 5
export const TAG_LENGTH = 12
export const LABEL_LIMIT = 3

/** 标签长度按“字符数 + 汉字数”计算，即汉字算两个。 */
export const tagLength = (tag: string): number => tag.length + (tag.match(/[一-龥]/g)?.length ?? 0)

/** 推荐标签 ID 的百位：1 为玩法标签，2 为主题标签。 */
const labelGroup = (id: number): number => Math.floor(id / 100)

type Check = (form: EditorForm, env: EditorEnv, v: Visibility) => Issue | null

const issue = (section: SectionId, field: string, key: string): Issue => ({
  section,
  field,
  key: `editor.rules.${key}`
})

/** 直接提示这条文案，而不是“请完善某分区”。 */
const toast = (section: SectionId, field: string, key: string): Issue => ({
  ...issue(section, field, key),
  toast: true
})

const when = (condition: boolean, make: () => Issue): Issue | null => (condition ? make() : null)

const BASIC: readonly Check[] = [
  (f) => when(!f.name.trim(), () => issue('basic', 'name', 'name')),
  (f, _e, v) =>
    when(v.removeReason && !f.removeDomainReason.trim(), () =>
      issue('basic', 'removeReason', 'removeReason')
    ),
  (f, _e, v) =>
    when(v.collection && f.inCollection && !f.collection, () =>
      issue('basic', 'collection', 'collection')
    ),
  (f) =>
    when(f.original === null && f.priType !== PRI.prerequisite, () =>
      issue('basic', 'original', 'original')
    ),
  (f, _e, v) => when(v.proof && f.proof.ref === null, () => issue('basic', 'proof', 'proof')),
  (f, _e, v) =>
    when(v.joint && f.jointActivity === true && !f.jointName, () =>
      issue('basic', 'jointName', 'jointName')
    ),
  (f, _e, v) =>
    when(v.joint && f.jointActivity === true && f.jointTags.length === 0, () =>
      issue('basic', 'jointTags', 'jointTags')
    )
]

const PRICE: readonly Check[] = [
  (f, _e, v) => when(v.price && !f.priceType, () => issue('price', 'priceType', 'priceType')),
  (f, e, v) =>
    when(
      v.price &&
        rankMode(e) &&
        f.priceType === 'diamond' &&
        (f.priceRank < 0 || f.priceRank >= e.ctx.priceRanks.length),
      () => issue('price', 'priceRank', 'priceRank')
    ),
  (f, e, v) =>
    when(v.price && hasChannelPrice(f, e) && f.channelPrice < f.price, () =>
      toast('price', 'channelPrice', 'channelPrice')
    )
]

const DETAIL: readonly Check[] = [
  (f) => when(richEmpty(f.info), () => issue('detail', 'info', 'info')),
  (f) => when(richLength(f.info) > INFO_LIMIT, () => issue('detail', 'info', 'infoTooLong')),
  (f, _e, v) =>
    when(v.online && f.weakOffline && !f.weakOfflineReason.trim(), () =>
      issue('online', 'weakReason', 'weakReason')
    )
]

/** 资源包格式不在当前类别的列表里（例如换了次类别）：提示与网页端相同。 */
function packTypeIssue(f: EditorForm, e: EditorEnv, v: Visibility): Issue | null {
  if (!v.pack || (v.ea && f.ea)) return null
  const rule = packageMismatch(f, e)
  if (!rule) return null
  return { ...toast('resource', 'pack', 'packType'), params: { list: rule.extensions.join('、') } }
}

function labelIssue(f: EditorForm, v: Visibility): Issue | null {
  if (!v.labels || f.officialItem) return null
  const groups = f.labels.map(labelGroup)
  if (f.labels.length > LABEL_LIMIT) return issue('resource', 'labels', 'labelsMax')
  if (!groups.includes(1)) return issue('resource', 'labels', 'labelsPlay')
  return groups.includes(2) ? null : issue('resource', 'labels', 'labelsTheme')
}

const RESOURCE: readonly Check[] = [
  (f) => when(f.priType === null, () => issue('resource', 'priType', 'priType')),
  (f, _e, v) =>
    when(v.subType && f.subType === null, () => issue('resource', 'subType', 'subType')),
  (f, _e, v) =>
    when(v.modSecond && !f.officialItem && f.modSecondType === null, () =>
      issue('resource', 'modSecond', 'modSecond')
    ),
  (f, _e, v) => labelIssue(f, v),
  (f, _e, v) =>
    when(v.effects && (f.priEffect === null || f.subEffect === null), () =>
      issue('resource', 'effects', 'effects')
    ),
  (f, _e, v) => when(v.rarity && f.rarity === null, () => issue('resource', 'rarity', 'rarity')),
  (f, _e, v) =>
    when(v.playPlan && f.playPlan && f.playPlanMonths === null, () =>
      issue('resource', 'playPlan', 'playPlanMonths')
    ),
  (f, _e, v) =>
    when(v.lobbyPlayers && f.lobby.tags.length === 0, () =>
      issue('resource', 'lobbyTags', 'lobbyTags')
    ),
  (f, _e, v) =>
    when(v.achievementFiles && f.lobby.achievementConfig === null, () =>
      toast('resource', 'achievementConfig', 'achievementConfig')
    ),
  (f, _e, v) =>
    when(v.achievementFiles && f.lobby.achievementBackground.ref === null, () =>
      toast('resource', 'achievementBackground', 'achievementBackground')
    ),
  (f, _e, v) =>
    when(v.mountCall && f.mountCall === null, () => issue('resource', 'mountCall', 'mountCall')),
  (f, e, v) =>
    when(
      v.bodyType &&
        (f.bodyType === null || !bodyTypeOptions(f, e).some((o) => o.value === f.bodyType)),
      () => issue('resource', 'bodyType', 'bodyType')
    ),
  (f, _e, v) =>
    when(v.pack && !(v.ea && f.ea) && f.pack === null, () => toast('resource', 'pack', 'pack')),
  packTypeIssue
]

const MEDIA: readonly Check[] = [
  (f, e, v) =>
    when(
      v.images && imageSlots(f, e).some((s) => s.required && !f.channels[String(s.id)]?.ref),
      () => toast('images', 'images', 'images')
    ),
  (f, _e, v) =>
    when(v.video && f.video.ref !== null && f.cover.ref === null, () =>
      toast('video', 'cover', 'needCover')
    ),
  (f, _e, v) =>
    when(v.video && f.video.ref === null && f.cover.ref !== null, () =>
      toast('video', 'video', 'needVideo')
    )
]

const CHECKS = [...BASIC, ...PRICE, ...DETAIL, ...RESOURCE, ...MEDIA]

/** 全部校验问题，按分区顺序排列。 */
export function validate(form: EditorForm, env: EditorEnv, v: Visibility): Issue[] {
  const issues = CHECKS.map((check) => check(form, env, v)).filter((i): i is Issue => i !== null)
  return issues.sort((a, b) => SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section))
}
