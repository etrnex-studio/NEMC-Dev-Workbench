import type {
  ResourceImageSlot,
  ResourcePriceType,
  ResourcesConsts
} from '../../../../../../shared/dto/resources'

interface Translator {
  t: (key: string) => string
  te: (key: string) => boolean
}

/** 定价类型的名称：优先用平台常量，没有时用本地文案，再没有时显示原值。 */
export function priceTypeTitle(
  types: readonly ResourcePriceType[],
  id: string,
  i18n: Translator
): string {
  const found = types.find((p) => p.id === id)?.title
  if (found) return found
  const key = `resources.price.types.${id}`
  return i18n.te(key) ? i18n.t(key) : id
}

/** 个性化皮肤的图片槽位：special_channel.pe[21] 指定的子集，没有配置时用全部槽位。 */
export function personaSlots(consts: ResourcesConsts | undefined): ResourceImageSlot[] {
  if (!consts) return []
  const ids = consts.personaChannelIds
  return consts.peChannels.filter((slot) => ids === null || ids.includes(slot.id))
}
