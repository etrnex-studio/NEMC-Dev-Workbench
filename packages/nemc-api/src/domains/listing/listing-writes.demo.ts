import { reject, type DemoRoute } from '../../demo/demo-router'
import {
  applyUrgent,
  changeItemStatus,
  deleteItem,
  itemPerfReviewPassApply,
  itemPerfServiceApply,
  postItemCopy,
  postItemPrice,
  postlobbyConfig,
  postPlayPlanByIds,
  postStorageKey
} from '../../endpoints/endpoints.gen'
import { asArray, asRecord, readFlag, readNumber, readString, type Raw } from '../../mapping/read'
import { COPY_BLOCKED_PRICE, demoId, stamp, type RawRow } from './listing-rows.demo'

const CATEGORY = 'pe'

export interface ListingDemoState {
  rows: RawRow[]
  details: Record<string, RawRow>
  seq: number
  /** 机审队列长度；机审类请求在未确认时总是先要求确认排队。 */
  queue: number
  /** 首次上架时提示保证金不足的组件。 */
  deposit: Set<string>
  user: Record<string, unknown>
  submissionQuota: {
    skin: { used: number; limit: number }
    non_skin: { used: number; limit: number }
  }
}

type StatusHandler = (row: RawRow, body: Raw, state: ListingDemoState) => unknown

const now = (): string => stamp(Date.now())
const queueCheck = (state: ListingDemoState) => ({
  need_check_apply: true,
  queue_length: state.queue
})

function goOnline(row: RawRow, body: Raw, state: ListingDemoState): unknown {
  const id = readString(row['item_id'])
  const weak =
    readFlag(row['weak_offline']) || readFlag(asRecord(row['sync_item_info'])['weak_offline'])
  if (!weak && state.deposit.has(id)) {
    // 只提示一次，缴纳后再次上架即可成功
    state.deposit.delete(id)
    return reject('no enough deposit', '50')
  }
  Object.assign(row, {
    status: 'online',
    online_time: now(),
    weak_offline: false,
    sync_item_info: null,
    op_platform: readString(body['op_platform'])
  })
  return {}
}

function exemptReview(row: RawRow, _body: Raw, state: ListingDemoState): unknown {
  const remain = readNumber(state.user['exempt_review_weak_offline_remain'])
  if (remain <= 0) return reject('fail', '今日免审弱下架次数已用完')
  state.user['exempt_review_weak_offline_remain'] = remain - 1
  row['weak_offline'] = true
  return {}
}

const STATUS_ACTIONS: Readonly<Record<string, StatusHandler>> = {
  apply_review: (row, body, state) => {
    if (!readFlag(body['is_check_apply'])) return queueCheck(state)
    const firstSubmit = !readString(row['apply_review_time'])
    Object.assign(row, { status: 'reviewing', apply_review_time: now(), queue_position: 0 })
    if (firstSubmit) {
      const pool = readNumber(row['pri_type']) === 4 ? 'skin' : 'non_skin'
      state.submissionQuota[pool].used += 1
    }
    return { need_check_apply: false, queue_length: 0 }
  },
  cancel_review: (row) => patch(row, { status: 'init', urgent_status: 0, queue_position: 0 }),
  'self-test-apply': (row, body, state) => {
    if (readFlag(body['self_test_pass_check'])) return patch(row, { status: 'self_test' })
    if (!readFlag(body['is_check_apply'])) return queueCheck(state)
    Object.assign(row, { status: 'self_test_prepare', queue_position: state.queue + 1 })
    return { need_check_apply: false, queue_length: 0 }
  },
  cancel_self_test: (row) => patch(row, { status: 'init', queue_position: 0 }),
  online: goOnline,
  appoint_online: (row, body) => {
    const at = body['appoint_online_time']
    if (at === null) return patch(row, { status: 'accept', appoint_online_time: null })
    return patch(row, { status: 'appoint_online', appoint_online_time: readString(at) })
  },
  exempt_review: exemptReview
}

function findRow(state: ListingDemoState, id: string | undefined): RawRow | undefined {
  return state.rows.find((r) => r['item_id'] === id)
}

function patch(row: RawRow, values: RawRow): object {
  Object.assign(row, values)
  return {}
}

const missing = () => reject('item not found', '组件不存在或已删除')

function withRow(state: ListingDemoState, handle: (row: RawRow, body: Raw) => unknown) {
  return ({ params, body }: { params: Readonly<Record<string, string>>; body: unknown }) => {
    const row = findRow(state, params['id'])
    return row ? handle(row, asRecord(body)) : missing()
  }
}

function statusRoutes(state: ListingDemoState): DemoRoute[] {
  return [
    {
      method: 'PUT',
      path: changeItemStatus.path(CATEGORY, ':id', ':action'),
      handle: ({ params, body }) => {
        const action = STATUS_ACTIONS[params['action'] ?? '']
        const row = findRow(state, params['id'])
        if (!action) return reject('demo_unsupported', '演示数据未覆盖该动作')
        return row ? action(row, asRecord(body), state) : missing()
      }
    },
    {
      method: 'POST',
      path: applyUrgent.path(CATEGORY, ':id'),
      handle: withRow(state, (row) => {
        state.user['remain_urgent_count'] = Math.max(
          0,
          readNumber(state.user['remain_urgent_count']) - 1
        )
        row['urgent_status'] = 1
        return {}
      })
    },
    {
      method: 'DELETE',
      path: deleteItem.path(CATEGORY, ':id'),
      handle: ({ params }) => {
        state.rows = state.rows.filter((r) => r['item_id'] !== params['id'])
        return {}
      }
    }
  ]
}

function copyRow(state: ListingDemoState, body: Raw): unknown {
  const row = findRow(state, readString(body['item_id']))
  if (!row) return missing()
  if (row['price_type'] === COPY_BLOCKED_PRICE)
    return reject('fail', '该资源的定价类型已下线，不能复制')
  state.seq += 1
  const copy = {
    ...row,
    item_id: demoId(state.seq),
    item_name: `${readString(row['item_name'])}（副本）`,
    status: 'init',
    create_time: now(),
    apply_review_time: '',
    online_time: ''
  }
  state.rows = [copy, ...state.rows]
  return {}
}

function lobbyRoutes(state: ListingDemoState): DemoRoute[] {
  return [
    {
      method: 'POST',
      path: postlobbyConfig.path(':id'),
      handle: withRow(state, (row, body) => {
        row['lobby_config_op_log'] = [{ ...body }]
        return {}
      })
    },
    {
      method: 'POST',
      path: postStorageKey.path(':id', ':op'),
      handle: ({ params, body }) => {
        const row = findRow(state, params['id'])
        if (!row) return missing()
        const b = asRecord(body)
        const env = readString(b['env'])
        const keys = asRecord(row['lobby_sort_key'])
        const current = asArray(keys[env]).map((k) => readString(k))
        const key = readString(b['key'])
        const next = params['op'] === 'add' ? [...current, key] : current.filter((k) => k !== key)
        row['lobby_sort_key'] = { ...keys, [env]: next }
        return {}
      }
    }
  ]
}

const PERF_STATUS: Readonly<Record<string, number>> = { apply: 2, cancel_apply: 1, question: 3 }

function manageRoutes(state: ListingDemoState): DemoRoute[] {
  return [
    {
      method: 'POST',
      path: postItemCopy.path(CATEGORY),
      handle: ({ body }) => copyRow(state, asRecord(body))
    },
    {
      method: 'POST',
      path: postItemPrice.path(CATEGORY, ':id'),
      handle: withRow(state, (row, body) => {
        row['price'] = readNumber(body['price'])
        if ('price_rank' in body) row['price_rank'] = readNumber(body['price_rank'])
        return {}
      })
    },
    {
      method: 'POST',
      path: itemPerfReviewPassApply.path(),
      handle: ({ body }) => {
        const row = findRow(state, readString(asRecord(body)['item_id']))
        if (!row) return missing()
        row['exempt_perf_review_state'] = 'exempt_submitted'
        row['exempt_perf_review_num'] = readNumber(row['exempt_perf_review_num']) + 1
        return {}
      }
    },
    {
      method: 'POST',
      path: itemPerfServiceApply.path(':action', ':id'),
      handle: ({ params }) => {
        const row = findRow(state, params['id'])
        if (!row) return missing()
        row['performance_service_status'] = PERF_STATUS[params['action'] ?? ''] ?? 1
        return {}
      }
    },
    {
      method: 'POST',
      path: postPlayPlanByIds.path(),
      handle: ({ body }) => {
        const ids = asArray(asRecord(body)['item_id_list']).map((v) => readString(v))
        for (const row of state.rows.filter((r) => ids.includes(readString(r['item_id']))))
          Object.assign(row, { pe_is_add_play_plan: true, rating_level: 'B' })
        return {}
      }
    }
  ]
}

export function listingWriteRoutes(state: ListingDemoState): DemoRoute[] {
  return [...statusRoutes(state), ...lobbyRoutes(state), ...manageRoutes(state)]
}
