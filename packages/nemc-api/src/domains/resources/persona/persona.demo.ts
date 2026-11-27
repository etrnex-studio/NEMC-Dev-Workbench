import { reject, type DemoRoute } from '../../../demo/demo-router'
import {
  changeSuitStatus,
  deleteItem,
  getPersonaList,
  getPersonaSuit,
  postCandidates,
  postPersonaSuit,
  searchSuitSubs
} from '../../../endpoints/endpoints.gen'
import { asArray, asRecord, readNumber, readString } from '../../../mapping/read'
import { demoImage } from '../combo/combo-records.demo'

type Raw = Record<string, unknown>

/** 个性化皮肤演示数据：覆盖列表每种状态与按钮条件；子部件按二级类别编号 101–202 虚构。 */
const PARTS: readonly Raw[] = [
  { item_id: 'demo-part-1', item_name: '演示帽子', persona_stypeid: 101 },
  { item_id: 'demo-part-2', item_name: '演示发型', persona_stypeid: 102 },
  { item_id: 'demo-part-3', item_name: '演示外套', persona_stypeid: 201 },
  { item_id: 'demo-part-4', item_name: '演示长裤', persona_stypeid: 202 },
  { item_id: 'demo-part-5', item_name: '演示礼帽', persona_stypeid: 101 }
]

const SEEDS: readonly (readonly [string, string, string, Raw?])[] = [
  ['demo-suit-1', '演示套装（未审核）', 'init'],
  ['demo-suit-2', '演示套装（审核中）', 'reviewing', { remindable: true, is_recommend: true }],
  ['demo-suit-3', '演示套装（已催促）', 'reviewing', { remindable: false }],
  ['demo-suit-4', '演示套装（已审核）', 'accept', { feedback: '演示反馈：可以上架。' }],
  ['demo-suit-5', '演示套装（已弱下架）', 'accept', { weak_offline: true }],
  [
    'demo-suit-6',
    '演示套装（定时上架）',
    'appoint_online',
    { appoint_online_time: '2026-12-01 10:00:00' }
  ],
  ['demo-suit-7', '演示套装（已上架）', 'online'],
  ['demo-suit-8', '演示套装（未通过）', 'reject', { feedback: '演示反馈：图标与套装内容不符。' }]
]

interface Suit {
  row: Raw
  detail: Raw
}

function seed(): Suit[] {
  return SEEDS.map(([id, name, status, extra], i) => ({
    row: {
      suit_id: id,
      suit_name: name,
      is_recommend: false,
      create_time: Date.UTC(2026, 10, 20 - i, 2),
      status,
      feedback: '',
      remindable: true,
      weak_offline: false,
      ...extra
    },
    detail: {
      suit_name: name,
      price_type: 'diamond',
      price: 100,
      description: `<p>${name}的详情介绍。</p>`,
      icon_url: demoImage('#b892ff'),
      charge_desc: '演示付费备注',
      is_recommend: extra?.['is_recommend'] === true,
      rarity: 1,
      item_ids: ['demo-part-1', 'demo-part-3'],
      dyeing: '#FFAA00',
      game_host: ''
    }
  }))
}

const STATUS_AFTER: Readonly<Record<string, string>> = {
  apply_review: 'reviewing',
  cancel_review: 'init',
  online: 'online'
}

function act(suit: Suit, action: string, body: Raw): void {
  if (action === 'remind') {
    suit.row['remindable'] = false
    return
  }
  if (action === 'appoint_online') {
    const at = body['appoint_online_time']
    Object.assign(
      suit.row,
      at ? { status: 'appoint_online', appoint_online_time: at } : { status: 'accept' }
    )
    return
  }
  const next = STATUS_AFTER[action]
  if (next) Object.assign(suit.row, { status: next, weak_offline: false })
}

function list(suits: Suit[], query: URLSearchParams) {
  const id = query.get('suit_id') ?? ''
  const name = query.get('suit_name') ?? ''
  const status = query.get('status') ?? ''
  const rows = suits
    .map((s) => s.row)
    .filter((r) => !id || readString(r['suit_id']).includes(id))
    .filter((r) => !name || readString(r['suit_name']).includes(name))
    .filter((r) => !status || r['status'] === status)
  const start = readNumber(query.get('start'))
  return { suits: rows.slice(start, start + readNumber(query.get('span'), 10)), count: rows.length }
}

function save(state: { suits: Suit[]; seq: number }, id: string | undefined, body: Raw) {
  const existing = state.suits.find((s) => s.row['suit_id'] === id)
  if (existing) {
    Object.assign(existing.detail, body)
    Object.assign(existing.row, {
      suit_name: body['suit_name'],
      is_recommend: body['is_recommend']
    })
    return { suit_id: id }
  }
  state.seq += 1
  const suitId = `demo-suit-new-${state.seq}`
  state.suits.unshift({
    row: {
      suit_id: suitId,
      suit_name: body['suit_name'],
      is_recommend: body['is_recommend'],
      create_time: Date.now(),
      status: 'init',
      remindable: true
    },
    detail: { ...body }
  })
  return { suit_id: suitId }
}

function partRoutes(): DemoRoute[] {
  return [
    {
      method: 'POST',
      path: searchSuitSubs.path(),
      handle: ({ body }) => {
        const ids = asArray(asRecord(body)['item_ids']).map((v) => readString(v))
        return { items: PARTS.filter((p) => ids.includes(readString(p['item_id']))) }
      }
    },
    {
      method: 'POST',
      path: postCandidates.path(),
      handle: ({ body }) => {
        const b = asRecord(body)
        const items = PARTS.filter(
          (p) =>
            p['persona_stypeid'] === readNumber(b['persona_stypeid']) &&
            readString(p['item_name']).includes(readString(b['prefix']))
        )
        return { items: items.map((p) => ({ item_id: p['item_id'], item_name: p['item_name'] })) }
      }
    }
  ]
}

export function personaDemoRoutes(): DemoRoute[] {
  const state = { suits: seed(), seq: 0 }
  const find = (id: string | undefined) => state.suits.find((s) => s.row['suit_id'] === id)
  return [
    { method: 'GET', path: getPersonaList.path(), handle: ({ query }) => list(state.suits, query) },
    ...partRoutes(),
    {
      method: 'POST',
      path: postPersonaSuit.path(undefined),
      handle: ({ body }) => save(state, undefined, asRecord(body))
    },
    {
      method: 'POST',
      path: postPersonaSuit.path(':id'),
      handle: ({ params, body }) => save(state, params['id'], asRecord(body))
    },
    {
      method: 'GET',
      path: getPersonaSuit.path(':id'),
      handle: ({ params }) => find(params['id'])?.detail ?? reject('item_not_found', '套装不存在')
    },
    ...(['PUT', 'POST'] as const).map((method) => ({
      method,
      path: changeSuitStatus.path(':id', ':action'),
      handle: ({ params, body }: { params: Readonly<Record<string, string>>; body: unknown }) => {
        const suit = find(params['id'])
        if (!suit) return reject('item_not_found', '套装不存在')
        act(suit, params['action'] ?? '', asRecord(body))
        return {}
      }
    })),
    {
      method: 'DELETE',
      path: deleteItem.path('pe_persona', ':id'),
      handle: ({ params }) => {
        state.suits = state.suits.filter((s) => s.row['suit_id'] !== params['id'])
        return {}
      }
    }
  ]
}
