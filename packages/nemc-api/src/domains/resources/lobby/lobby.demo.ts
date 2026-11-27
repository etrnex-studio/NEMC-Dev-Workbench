import { reject, type DemoRoute } from '../../../demo/demo-router'
import {
  getGoodGroupsByGameType,
  getGoodsDetailByGameType,
  getGoodsListByGameType,
  getGoodsSummary,
  handleDeleteGood,
  handleGoodByGameType,
  operateGroupByGameType,
  postGoodsByGameType,
  postGoodsListByGameType,
  sortGroupByGameType
} from '../../../endpoints/endpoints.gen'
import { asArray, asRecord, readNumber, readString } from '../../../mapping/read'
import { demoImage } from '../combo/combo-records.demo'

type Raw = Record<string, unknown>

/** 联机大厅商品演示数据：覆盖库存表每种状态、承接礼包与定时更新；全部虚构。 */
const LOBBIES: readonly Raw[] = [
  { item_id: 'demo-lobby-1', item_name: '演示联机大厅', is_top: true },
  { item_id: 'demo-lobby-2', item_name: '演示空岛联机', is_top: false }
]

const GOODS_SEED: readonly (readonly [string, string, string, number, string, string])[] = [
  ['demo-goods-1', '演示道具甲', 'g1', 60, 'diamond', 'online'],
  ['demo-goods-2', '演示礼包', 'g1', 0, 'gift', 'online'],
  ['demo-goods-3', '演示外观乙', 'g2', 120, 'diamond', 'online'],
  ['demo-goods-4', '待提交商品', '', 10, 'diamond', 'init'],
  ['demo-goods-5', '被拒绝商品', 'g1', 10, 'free', 'reject'],
  ['demo-goods-6', '审核中商品', 'g2', 10, 'diamond', 'reviewing'],
  ['demo-goods-7', '已过审商品', 'g2', 10, 'nosale', 'accept'],
  ['demo-goods-8', '自测中商品', 'g1', 10, 'diamond', 'self_test'],
  ['demo-goods-9', '打包中商品', 'g1', 10, 'diamond', 'self_test_prepare'],
  ['demo-goods-10', '处理中商品', 'g1', 10, 'diamond', 'preparing'],
  ['demo-goods-11', '已提交商品', 'g2', 10, 'point', 'submitted']
]

const COLORS = ['#52a535', '#5b9bff', '#e3a93d', '#b892ff', '#4cc9d4', '#f0716a']

interface State {
  groups: Raw[]
  goods: Raw[]
  appointAt: string | null
  seq: number
}

function seedGoods(): Raw[] {
  return GOODS_SEED.map(([id, name, group, price, priceType, status], i) => ({
    goods_id: id,
    name,
    group_id: group,
    order: i + 1,
    price,
    price_type: priceType,
    status,
    reject_msg: status === 'reject' ? '打包失败：演示商品的 uuid 与已有商品重复。' : '',
    mall_image: { url: demoImage(COLORS[i % COLORS.length] ?? '#52a535'), title: '商品封面' },
    brief: `${name}的简介`,
    command: '/give @s diamond 1',
    purchase_limit: -1,
    purchase_scene: [1, 2],
    charge_type: 'mods',
    charge_desc: '演示付费备注',
    info: `${name}的详情信息。`
  }))
}

const ONLINE = new Set(['online'])

function summary(state: State) {
  const online = state.goods.filter((g) => ONLINE.has(readString(g['status']))).length
  const items = LOBBIES.map((l, i) => ({
    ...l,
    online_count: i === 0 ? online : 0,
    total_count: i === 0 ? state.goods.length : 0
  }))
  return { items, count: items.length }
}

const goodsOf = (state: State, lobbyId: string | undefined): Raw[] =>
  lobbyId === 'demo-lobby-1' ? state.goods : []

function readRoutes(state: State): DemoRoute[] {
  return [
    // summary 必须排在 :id 前面，否则会被当成联机大厅 ID
    { method: 'GET', path: getGoodsSummary.path('pe'), handle: () => summary(state) },
    {
      method: 'GET',
      path: getGoodGroupsByGameType.path('pe', ':id'),
      handle: ({ params }) => ({ groups: goodsOf(state, params['id']).length ? state.groups : [] })
    },
    {
      method: 'GET',
      path: getGoodsListByGameType.path('pe', ':id', 'show-window'),
      handle: ({ params }) => ({
        goods: goodsOf(state, params['id']).filter((g) => ONLINE.has(readString(g['status']))),
        good_appoint_online_time: state.appointAt
      })
    },
    {
      method: 'GET',
      path: getGoodsListByGameType.path('pe', ':id', undefined),
      handle: ({ params }) => ({ goods: goodsOf(state, params['id']) })
    },
    {
      method: 'GET',
      path: getGoodsDetailByGameType.path('pe', ':id', ':goods'),
      handle: ({ params }) =>
        state.goods.find((g) => g['goods_id'] === params['goods']) ??
        reject('goods_not_found', '商品不存在')
    }
  ]
}

const STATUS_AFTER: Readonly<Record<string, string>> = {
  reviewing: 'reviewing',
  cancel_review: 'init',
  online: 'online',
  offline: 'accept',
  self_test: 'self_test',
  cancel_self_test: 'init'
}

function saveGoods(state: State, goodsId: string | undefined, body: Raw) {
  const existing = state.goods.find((g) => g['goods_id'] === goodsId)
  if (existing) {
    Object.assign(existing, body, { status: 'init' })
    return {}
  }
  state.seq += 1
  state.goods.push({
    ...body,
    goods_id: `demo-goods-new-${state.seq}`,
    order: state.goods.length + 1,
    status: 'init',
    reject_msg: ''
  })
  return {}
}

function goodsRoutes(state: State): DemoRoute[] {
  const ids = (body: unknown) => asArray(asRecord(body)['goods_id_list']).map((v) => readString(v))
  return [
    {
      method: 'POST',
      path: postGoodsByGameType.path('pe', ':id', undefined),
      handle: ({ body }) => saveGoods(state, undefined, asRecord(body))
    },
    {
      method: 'PUT',
      path: postGoodsByGameType.path('pe', ':id', ':goods'),
      handle: ({ params, body }) => saveGoods(state, params['goods'], asRecord(body))
    },
    {
      method: 'POST',
      path: handleDeleteGood.path('pe', ':id'),
      handle: ({ body }) => {
        const removed = ids(body)
        state.goods = state.goods.filter(
          (g) => !removed.includes(readString(g['goods_id'])) || g['status'] === 'online'
        )
        return {}
      }
    },
    {
      method: 'PUT',
      path: handleGoodByGameType.path('pe', ':id', ':action'),
      handle: ({ params, body }) => {
        const next = STATUS_AFTER[params['action'] ?? '']
        if (!next) return reject('bad_action', '不支持的操作')
        for (const g of state.goods)
          if (ids(body).includes(readString(g['goods_id']))) g['status'] = next
        return {}
      }
    }
  ]
}

function windowRoutes(state: State): DemoRoute[] {
  return [
    {
      method: 'POST',
      path: postGoodsListByGameType.path('pe', ':id', ':action'),
      handle: ({ params, body }) => {
        const b = asRecord(body)
        if (params['action'] === 'appoint_submit') {
          const at = b['appoint_online_time']
          state.appointAt = typeof at === 'string' ? at : null
          return {}
        }
        for (const edit of asArray(b['edits']).map(asRecord)) {
          const g = state.goods.find((x) => x['goods_id'] === edit['goods_id'])
          if (g) Object.assign(g, { group_id: edit['group_id'], order: readNumber(edit['order']) })
        }
        return {}
      }
    }
  ]
}

function groupRoutes(state: State): DemoRoute[] {
  const path = operateGroupByGameType.path('pe', ':id', ':group')
  return [
    {
      method: 'POST',
      path: operateGroupByGameType.path('pe', ':id', undefined),
      handle: ({ body }) => {
        state.seq += 1
        const id = `g-new-${state.seq}`
        state.groups.push({ group_id: id, name: readString(asRecord(body)['name']) })
        return { group_id: id }
      }
    },
    {
      method: 'PUT',
      path,
      handle: ({ params, body }) => {
        const g = state.groups.find((x) => x['group_id'] === params['group'])
        if (g) g['name'] = readString(asRecord(body)['name'])
        return {}
      }
    },
    {
      method: 'DELETE',
      path,
      handle: ({ params }) => {
        state.groups = state.groups.filter((x) => x['group_id'] !== params['group'])
        for (const g of state.goods) if (g['group_id'] === params['group']) g['group_id'] = ''
        return {}
      }
    },
    {
      method: 'PUT',
      path: sortGroupByGameType.path('pe', ':id'),
      handle: ({ body }) => {
        const order = asArray(asRecord(body)['groups']).map((v) => readString(v))
        state.groups.sort(
          (a, b) =>
            order.indexOf(readString(a['group_id'])) - order.indexOf(readString(b['group_id']))
        )
        return {}
      }
    }
  ]
}

export function lobbyDemoRoutes(): DemoRoute[] {
  const state: State = {
    groups: [
      { group_id: 'g1', name: '道具' },
      { group_id: 'g2', name: '外观' }
    ],
    goods: seedGoods(),
    appointAt: null,
    seq: 0
  }
  // 分类排序（PUT …/groups/）要排在商品状态动作（PUT …/:action）前面
  return [
    ...readRoutes(state),
    ...groupRoutes(state),
    ...windowRoutes(state),
    ...goodsRoutes(state)
  ]
}
