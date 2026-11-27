import {
  asArray,
  asRecord,
  readFlag,
  readNumber,
  readString,
  type Page,
  type Raw
} from '../../../mapping/read'
import { readStatus, readTime } from '../context.mapper'
import type {
  PersonaDetail,
  PersonaInput,
  PersonaPart,
  PersonaRow,
  PersonaSortKey
} from './persona.types'

export const PERSONA_SORT: Readonly<Record<PersonaSortKey, string>> = {
  id: 'suit_id',
  name: 'suit_name',
  recommended: 'is_recommend',
  createdAt: 'create_time',
  status: 'status'
}

export function toPersonaPage(data: unknown): Page<PersonaRow> {
  const d = asRecord(data)
  const items = asArray(d['suits']).map((raw) => {
    const r = asRecord(raw)
    return {
      id: readString(r['suit_id']),
      name: readString(r['suit_name']),
      recommended: readFlag(r['is_recommend']),
      createdAt: readTime(r['create_time']),
      status: readStatus(r['status']),
      feedback: readString(r['feedback']),
      remindable: readFlag(r['remindable']),
      weakOffline: readFlag(r['weak_offline']),
      appointOnlineAt: readTime(r['appoint_online_time'])
    }
  })
  return { items, total: readNumber(d['count']) }
}

export function toPersonaDetail(id: string, data: unknown): PersonaDetail {
  const d = asRecord(data)
  const rarity = readNumber(d['rarity'], Number.NaN)
  return {
    id,
    name: readString(d['suit_name']),
    priceType: readString(d['price_type']),
    price: readNumber(d['price']),
    descriptionHtml: readString(d['description']),
    iconUrl: readString(d['icon_url']),
    chargeDesc: readString(d['charge_desc']),
    recommended: readFlag(d['is_recommend']),
    rarity: Number.isNaN(rarity) ? null : rarity,
    partIds: asArray(d['item_ids'])
      .map((v) => readString(v))
      .filter(Boolean),
    dyeing: readString(d['dyeing']),
    gameHost: readString(d['game_host'])
  }
}

export function toParts(data: unknown): PersonaPart[] {
  return asArray(asRecord(data)['items']).map((raw) => {
    const r = asRecord(raw)
    return {
      id: readString(r['item_id']),
      name: readString(r['item_name']),
      subTypeId: readNumber(r['persona_stypeid'])
    }
  })
}

export function toPersonaBody(input: PersonaInput): Raw {
  return {
    suit_name: input.name,
    rarity: input.rarity,
    price_type: input.priceType,
    price: input.price,
    game_host: input.gameHost,
    charge_desc: input.chargeDesc,
    is_recommend: input.recommended,
    dyeing: input.dyeing,
    description: input.descriptionHtml,
    icon_url: input.iconUrl,
    item_ids: input.partIds
  }
}
