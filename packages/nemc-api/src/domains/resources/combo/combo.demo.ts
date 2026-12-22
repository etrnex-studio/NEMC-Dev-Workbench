import { reject, type DemoRoute } from '../../../demo/demo-router'
import {
  changeCombineStatus,
  createCombine,
  getCategory,
  getCombineDetail,
  getCombineList,
  getComboFeedback,
  getTableList,
  putComboExemptReview,
  putCombineToUnion,
  putOwnerUnion,
  putPartnerUnion,
  putRefreshUnionToken,
  updateCombine
} from '../../../endpoints/endpoints.gen'
import { asArray, asRecord, readString } from '../../../mapping/read'
import { demoImage, PE_ITEMS, relateItem, seedCombos, type ComboRecord } from './combo-records.demo'

type Raw = Record<string, unknown>

interface State {
  readonly combos: ComboRecord[]
  seq: number
  /** 第一次提审时演示“排队过长”的确认。 */
  queueWarned: boolean
}

const SORTABLE = new Set(['item_name', 'create_time', 'apply_review_time', 'status'])

function sortRows(rows: Raw[], query: URLSearchParams): Raw[] {
  const key = query.get('sort') ?? ''
  if (!SORTABLE.has(key)) return rows
  const sign = query.get('order') === 'DESC' ? -1 : 1
  return [...rows].sort((a, b) => String(a[key] ?? '').localeCompare(String(b[key] ?? '')) * sign)
}

function page(rows: Raw[], query: URLSearchParams): Raw[] {
  const start = Number(query.get('start') ?? 0)
  const span = Number(query.get('span') ?? 10)
  return rows.slice(start, start + span)
}

function list(state: State, query: URLSearchParams) {
  const keyword = query.get('fuzzy_key') ?? ''
  const statuses = query.getAll('status[]')
  const rows = state.combos
    .map((c) => c.row)
    .filter(
      (r) =>
        !keyword || `${readString(r['item_name'])}${readString(r['item_id'])}`.includes(keyword)
    )
    .filter((r) => statuses.length === 0 || statuses.includes(readString(r['status'])))
  return { data: page(sortRows(rows, query), query), count: rows.length, top_count: 0 }
}

function peItems(query: URLSearchParams) {
  const keyword = query.get('fuzzy_key') ?? ''
  const types = query.getAll('pri_type[]').filter((t) => t !== 'all')
  const rows = PE_ITEMS.filter(
    (i) =>
      (!keyword || `${readString(i['item_name'])}${readString(i['item_id'])}`.includes(keyword)) &&
      (types.length === 0 || types.includes(readString(i['pri_type'])))
  )
  return { item: page([...rows], query), count: rows.length }
}

const find = (state: State, id: string | undefined) =>
  state.combos.find((c) => c.row['item_id'] === id)

function setStatus(record: ComboRecord, status: string, extra: Raw = {}): void {
  Object.assign(record.row, { status, ...extra })
  Object.assign(record.detail, { status, ...extra })
}

function statusAction(record: ComboRecord, action: string, body: Raw): void {
  const at = body['appoint_online_time']
  const handlers: Readonly<Record<string, () => void>> = {
    apply_review: () => setStatus(record, 'reviewing', { apply_review_time: Date.now() }),
    cancel_review: () => setStatus(record, 'init', { urgent_status: 0 }),
    self_test: () => setStatus(record, 'self_test'),
    cancel_self_test: () => setStatus(record, 'init'),
    urgent: () => Object.assign(record.row, { urgent_status: 1 }),
    online: () => setStatus(record, 'online', { weak_offline: false, online_time: Date.now() }),
    appoint_online: () =>
      at
        ? setStatus(record, 'appoint_online', { appoint_online_time: at })
        : setStatus(record, 'accept')
  }
  handlers[action]?.()
}

function applyReview(state: State, record: ComboRecord, body: Raw) {
  if (!state.queueWarned && body['is_check_apply'] !== true) {
    state.queueWarned = true
    return { need_check_apply: true, queue_length: 128 }
  }
  statusAction(record, 'apply_review', body)
  return {}
}

function readRoutes(state: State): DemoRoute[] {
  return [
    { method: 'GET', path: getCombineList.path(), handle: ({ query }) => list(state, query) },
    { method: 'GET', path: getTableList.path('pe'), handle: ({ query }) => peItems(query) },
    {
      method: 'GET',
      path: getCategory.path('pe', ':id'),
      handle: ({ params }) => {
        const item = PE_ITEMS.find((i) => i['item_id'] === params['id'])
        if (!item) return reject('item_not_found', '作品不存在')
        return {
          info: `<p>${readString(item['item_name'])}的详情介绍。</p>`,
          channel: [
            { channel_id: 1, channel_url: demoImage('#5b9bff') },
            { channel_id: 7, channel_url: demoImage('#e3a93d') }
          ]
        }
      }
    },
    {
      method: 'GET',
      path: getComboFeedback.path(':id'),
      handle: () => ({
        feedback: '演示审核意见：详情介绍中的截图与实际内容不符，请更换后重新提审。'
      })
    },
    {
      method: 'GET',
      path: getCombineDetail.path(':id'),
      handle: ({ params }) =>
        find(state, params['id'])?.detail ?? reject('item_not_found', '整合包不存在')
    }
  ]
}

function saveRoutes(state: State): DemoRoute[] {
  return [
    {
      method: 'POST',
      path: createCombine.path(),
      handle: ({ body }) => {
        state.seq += 1
        const id = `demo-combo-new-${state.seq}`
        const b = asRecord(body)
        const detail = {
          ...b,
          status: 'init',
          pack_type: 0,
          is_creator: true,
          relate_item_list: relateRows(b)
        }
        const row = {
          item_id: id,
          item_name: b['item_name'],
          create_time: Date.now(),
          status: 'init',
          is_creator: true
        }
        state.combos.unshift({ row, detail })
        return { item_id: id }
      }
    },
    {
      method: 'PUT',
      path: updateCombine.path(':id'),
      handle: ({ params, body }) => {
        const record = find(state, params['id'])
        if (!record) return reject('item_not_found', '整合包不存在')
        const b = asRecord(body)
        Object.assign(record.detail, b, { relate_item_list: relateRows(b) })
        Object.assign(record.row, { item_name: b['item_name'] })
        return {}
      }
    }
  ]
}

/** 保存时只回传 item_id 与 is_core，演示平台据此补全资源行。 */
function relateRows(body: Raw): Raw[] {
  return asArray(body['relate_item_list']).map((v) => {
    const r = asRecord(v)
    return { ...relateItem(readString(r['item_id'])), is_core: r['is_core'] === true }
  })
}

function statusRoutes(state: State): DemoRoute[] {
  return [
    {
      method: 'PUT',
      path: putComboExemptReview.path(':id'),
      handle: ({ params }) => {
        const record = find(state, params['id'])
        if (record) setStatus(record, 'accept', { weak_offline: true })
        return {}
      }
    },
    {
      method: 'PUT',
      path: changeCombineStatus.path(':id', ':action'),
      handle: ({ params, body }) => {
        const record = find(state, params['id'])
        if (!record) return reject('item_not_found', '整合包不存在')
        if (params['action'] === 'apply_review') return applyReview(state, record, asRecord(body))
        statusAction(record, params['action'] ?? '', asRecord(body))
        return {}
      }
    }
  ]
}

const shareLink = () => ({
  share_token: `demo-invite-${Math.random().toString(36).slice(2, 8)}`,
  share_token_expire: Math.floor(Date.now() / 1000) + 7 * 86_400
})

const OWNER_STEPS: Readonly<Record<string, number>> = {
  lock_edit: 2,
  open_edit: 1,
  final_confirm: 4
}

function partnerChange(record: ComboRecord, params: Raw, body: Raw): void {
  const list = asArray(record.detail['relate_item_list']).map(asRecord)
  if (params['action'] === 'confirm') {
    record.detail['relate_item_list'] = list.map((i) => ({ ...i, is_confirm: true }))
    return
  }
  const removed = asArray(body['del_item_ids']).map((v) => readString(v))
  const added = asArray(body['add_item_ids']).map((id) =>
    relateItem(readString(id), { partner: true })
  )
  record.detail['relate_item_list'] = [
    ...list.filter((i) => !removed.includes(readString(i['item_id']))),
    ...added
  ]
}

function unionRoutes(state: State): DemoRoute[] {
  const withRecord = (id: string | undefined, fn: (r: ComboRecord) => unknown) => {
    const record = find(state, id)
    return record ? fn(record) : reject('item_not_found', '整合包不存在')
  }
  return [
    {
      method: 'POST',
      path: putCombineToUnion.path(':id'),
      handle: ({ params }) =>
        withRecord(params['id'], (r) => {
          const link = shareLink()
          Object.assign(r.detail, { is_union: true, union_status: 1, ...link })
          Object.assign(r.detail, { union_dev_infos: [{ head_img: '', nickname: '演示开发者' }] })
          return link
        })
    },
    {
      method: 'POST',
      path: putOwnerUnion.path(':action', ':id'),
      handle: ({ params }) =>
        withRecord(params['id'], (r) => {
          r.detail['union_status'] = OWNER_STEPS[params['action'] ?? ''] ?? r.detail['union_status']
          return {}
        })
    },
    {
      method: 'POST',
      path: putPartnerUnion.path(':action', ':id'),
      handle: ({ params, body }) =>
        withRecord(params['id'], (r) => (partnerChange(r, params, asRecord(body)), {}))
    },
    {
      method: 'POST',
      path: putRefreshUnionToken.path(':id'),
      handle: ({ params }) =>
        withRecord(params['id'], (r) => {
          const link = shareLink()
          Object.assign(r.detail, link)
          return link
        })
    }
  ]
}

export function comboDemoRoutes(): DemoRoute[] {
  const state: State = { combos: seedCombos(), seq: 0, queueWarned: false }
  return [...readRoutes(state), ...saveRoutes(state), ...statusRoutes(state), ...unionRoutes(state)]
}
