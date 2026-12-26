import { pass, type DemoRoute } from '../../demo/demo-router'
import {
  getCategory,
  getQueueLength,
  getReviewFeedback,
  getSubmissionQuota,
  getTableList,
  postComMatainList
} from '../../endpoints/endpoints.gen'
import { readFlag, readNumber, readString } from '../../mapping/read'
import { listingWriteRoutes, type ListingDemoState } from './listing-writes.demo'
import {
  DEFAULT_FEEDBACK,
  DEPOSIT_REQUIRED,
  FEEDBACK,
  BASE_ROW,
  MAINTAIN_ITEMS,
  seedRows,
  stamp,
  type RawRow
} from './listing-rows.demo'
import { DETAIL_BASE, demoIcon, detailExtras, LISTING_DEMO_USER } from './listing-settings.demo'

const CATEGORY = 'pe'

type Filter = (row: RawRow, value: string) => boolean

const listOf = (value: string): string[] => value.split('__').filter(Boolean)
const nameOf = (row: RawRow): string => readString(row['item_name'])

/** 列表、前置模组搜索与畅玩计划候选共用同一个列表接口，按查询参数过滤。 */
const FILTERS: Readonly<Record<string, Filter>> = {
  fuzzy_key: (row, v) => nameOf(row).includes(v) || readString(row['item_id']).includes(v),
  item_name: (row, v) => nameOf(row).includes(v),
  status: (row, v) => listOf(v).includes(readString(row['status'])),
  pri_type: (row, v) => listOf(v).includes(readString(row['pri_type'])),
  price_type: (row, v) => listOf(v).includes(readString(row['price_type'])),
  pe_is_add_play_plan: (row, v) => readFlag(row['pe_is_add_play_plan']) === (v === 'true')
}

function sortRows(rows: RawRow[], query: URLSearchParams): RawRow[] {
  const key = query.get('sort')
  if (!key) return rows
  const sign = query.get('order') === 'DESC' ? -1 : 1
  return [...rows].sort((a, b) => sign * String(a[key] ?? '').localeCompare(String(b[key] ?? '')))
}

function listRows(state: ListingDemoState, query: URLSearchParams) {
  const matched = state.rows.filter((row) =>
    Object.entries(FILTERS).every(([param, filter]) => {
      const value = query.get(param)
      return !value || filter(row, value)
    })
  )
  const start = readNumber(query.get('start'))
  const span = readNumber(query.get('span'), 10)
  return { item: sortRows(matched, query).slice(start, start + span), count: matched.length }
}

/** 编辑页的“官方联动”与详情共用路径段数，这里一并应答，避免被详情路由吞掉。 */
const JOINT_ACTIVITY = {
  data: [
    { name: 'demo_joint', show: '演示联动', instruction: '<p>说明</p>', tag: { t1: '道具联动' } }
  ]
}

function detailOf(state: ListingDemoState, id: string): unknown {
  if (id === 'get_joint_activity') return JOINT_ACTIVITY
  const row = state.rows.find((r) => r['item_id'] === id)
  // 不是上架管理的演示组件时交给其他领域（例如周末秒杀的作品查询）
  if (!row) return pass()
  const channel = [{ channel_id: 5, channel_url: demoIcon(id) }]
  return { ...DETAIL_BASE, channel, ...row, ...state.details[id] }
}

function readRoutes(state: ListingDemoState): DemoRoute[] {
  return [
    {
      method: 'GET',
      path: getTableList.path(CATEGORY),
      // 推广位（scene）、整合包按类选品（pri_type[]）与数据分析选品（带 item_name 且无 pri_type）交给下游领域
      handle: ({ query }) =>
        query.has('scene') ||
        query.has('pri_type[]') ||
        (query.has('item_name') && !query.has('pri_type'))
          ? pass()
          : listRows(state, query)
    },
    {
      method: 'GET',
      path: getCategory.path(CATEGORY, ':id'),
      handle: ({ params }) => detailOf(state, params['id'] ?? '')
    },
    {
      method: 'GET',
      path: getReviewFeedback.path(CATEGORY, ':id'),
      handle: ({ params }) => FEEDBACK[params['id'] ?? ''] ?? DEFAULT_FEEDBACK
    },
    {
      method: 'GET',
      path: getQueueLength.path(),
      handle: () => ({ queue_length: state.queue })
    },
    {
      method: 'GET',
      path: getSubmissionQuota.path(),
      handle: ({ query }) => {
        const platform = query.get('category') || CATEGORY
        return {
          quota_list: [
            { platform, pool: 'skin', ...state.submissionQuota.skin },
            { platform, pool: 'non_skin', ...state.submissionQuota.non_skin }
          ]
        }
      }
    },
    {
      method: 'POST',
      path: postComMatainList.path(),
      handle: () => {
        // 公告看过一次后平台清掉红点
        state.user['maintain_items_red_dot'] = false
        return { items: MAINTAIN_ITEMS }
      }
    }
  ]
}

function upsertRow(state: ListingDemoState, item: Record<string, unknown>): void {
  const id = readString(item['item_id'])
  if (!id) return
  // 状态以列表一侧为准，详情里不带编辑页保存时的旧状态
  const detail = { ...item }
  delete detail['status']
  state.details[id] = detail
  const row = state.rows.find((r) => r['item_id'] === id)
  const name = readString(item['item_name'])
  if (row) {
    row['item_name'] = name
    // 与真实平台一致：编辑/更新已上架或未通过的组件后回到待提交审核（init）
    if (row['status'] === 'online' || row['status'] === 'reject') row['status'] = 'init'
    return
  }
  state.rows.unshift({
    ...BASE_ROW,
    item_id: id,
    item_name: name,
    pri_type: item['pri_type'] ?? BASE_ROW['pri_type'],
    status: 'init',
    create_time: stamp(Date.now()),
    apply_review_time: '',
    online_time: ''
  })
}

export interface ListingDemo {
  readonly routes: DemoRoute[]
  /** 编辑页新建或保存的组件：新建时加入列表，之后只更新名称与详情（状态由上架管理的动作维护）。 */
  readonly upsert: (item: Record<string, unknown>) => void
  /** 合并进 users/me 的字段；免审弱下架与加急会改变其中的剩余次数。 */
  readonly userInfo: () => Record<string, unknown>
}

/** 每次调用得到一份独立的内存状态。 */
export function listingDemo(now = Date.now()): ListingDemo {
  const state: ListingDemoState = {
    rows: seedRows(now),
    details: { ...detailExtras(Math.floor(now / 1000)) },
    seq: 300,
    queue: 30,
    deposit: new Set(DEPOSIT_REQUIRED),
    user: { ...LISTING_DEMO_USER },
    submissionQuota: {
      skin: { used: 2, limit: 100 },
      non_skin: { used: 3, limit: 20 }
    }
  }
  return {
    routes: [...readRoutes(state), ...listingWriteRoutes(state)],
    upsert: (item) => upsertRow(state, item),
    userInfo: () => ({ ...state.user })
  }
}
