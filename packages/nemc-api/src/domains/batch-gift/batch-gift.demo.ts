import { raw, reject, type DemoRoute } from '../../demo/demo-router'
import {
  confirmBatchGiftPay,
  createBatchGiftOrder,
  deleteBatchGiftOrder,
  getBatchGiftDetail,
  getBatchGiftList,
  getBatchGiftTemplate,
  sendBatchGiftPayCode
} from '../../endpoints/endpoints.gen'
import { asRecord, readNumber, readString } from '../../mapping/read'

/** 演示支付验证码；真实平台的验证码发到绑定的玩家账号邮箱。 */
export const DEMO_PAY_CODE = '123456'

type Order = Record<string, unknown> & {
  _id: string
  status: string
  lines: Record<string, unknown>[]
}

const line = (uid: string, status: string, fail = '') => ({
  player_uid: uid,
  item_id: '4630001',
  item_name: '星露农场',
  price: 300,
  discount: 80,
  status,
  fail_reason: fail
})

function seedOrders(now: number): Order[] {
  const done = [line('10001', 'success'), line('10002', 'already_owned')]
  return [
    {
      _id: 'BG20261120001',
      total_count: 2,
      estimated_amount: 480,
      actual_amount: 240,
      success_count: 1,
      fail_count: 1,
      timeout_count: 0,
      status: 'completed',
      created_at: now - 86_400 * 4,
      report_url: 'demo',
      lines: done
    },
    {
      _id: 'BG20261122001',
      total_count: 3,
      estimated_amount: 720,
      status: 'created',
      created_at: now - 3600,
      lines: [line('10003', 'pending'), line('10004', 'pending'), line('10005', 'pending')]
    },
    {
      _id: 'BG20261101001',
      total_count: 1,
      estimated_amount: 240,
      status: 'closed',
      created_at: now - 86_400 * 20,
      lines: [line('10006', 'uid_not_found', 'UID 不存在')]
    }
  ]
}

const publicOrder = ({ lines: _lines, ...order }: Order) => order

interface DemoState {
  orders: Order[]
  find(id: string | undefined): Order | undefined
}

const payable = (o: Order | undefined): o is Order =>
  o !== undefined && (o.status === 'created' || o.status === 'paying')

function readRoutes({ orders, find }: DemoState): DemoRoute[] {
  return [
    {
      method: 'GET',
      path: getBatchGiftList.path(),
      handle: ({ query }) => {
        const list = orders.filter(
          (o) =>
            (!query.get('status') || o.status === query.get('status')) &&
            (!query.get('order_id') || o._id.includes(query.get('order_id') ?? ''))
        )
        const start = Number(query.get('start') ?? 0)
        const span = Number(query.get('span') ?? 10)
        return { orders: list.slice(start, start + span).map(publicOrder), total: list.length }
      }
    },
    {
      method: 'GET',
      path: getBatchGiftDetail.path(':id'),
      handle: ({ params }) => {
        const order = find(params['id'])
        if (!order) return reject('not_found', '订单不存在')
        // 演示：发货中的订单在下一次查询时完成
        if (order.status === 'delivering') {
          order.status = 'completed'
          order.lines = order.lines.map((l) => ({ ...l, status: 'success' }))
          Object.assign(order, {
            success_count: order.lines.length,
            fail_count: 0,
            report_url: 'demo'
          })
        }
        return { status: order.status, report_url: order['report_url'] ?? '', items: order.lines }
      }
    },
    {
      method: 'GET',
      path: getBatchGiftTemplate.path(),
      handle: () =>
        raw(
          `${String.fromCharCode(0xfeff)}玩家uid,模组id\n10001,4630001\n`,
          'text/csv; charset=utf-8'
        )
    }
  ]
}

function writeRoutes({ orders, find }: DemoState): DemoRoute[] {
  return [
    {
      method: 'POST',
      path: createBatchGiftOrder.path(),
      handle: ({ body }) => {
        if (!readString(asRecord(body)['file_url'])) return reject('params error', '缺少文件地址')
        const id = `BG${Date.now()}`
        const lines = [line('20001', 'pending'), line('20002', 'pending')]
        orders.unshift({
          _id: id,
          total_count: 2,
          estimated_amount: 480,
          status: 'created',
          created_at: Math.floor(Date.now() / 1000),
          lines
        })
        return { total_count: 3, dedup_count: 1, estimated_amount: 480 }
      }
    },
    {
      method: 'POST',
      path: sendBatchGiftPayCode.path(':id'),
      handle: ({ params }) =>
        payable(find(params['id'])) ? {} : reject('status_error', '订单状态不允许支付')
    },
    {
      method: 'POST',
      path: confirmBatchGiftPay.path(':id'),
      handle: ({ params, body }) => {
        const order = find(params['id'])
        if (!payable(order)) return reject('status_error', '订单状态不允许支付')
        if (readString(asRecord(body)['verify_code']) !== DEMO_PAY_CODE)
          return reject('code_error', '验证码错误')
        Object.assign(order, {
          status: 'delivering',
          actual_amount: readNumber(order['estimated_amount'])
        })
        return {}
      }
    },
    {
      method: 'POST',
      path: deleteBatchGiftOrder.path(':id'),
      handle: ({ params }) => {
        const index = orders.findIndex((o) => o._id === params['id'] && payable(o))
        if (index < 0) return reject('status_error', '只能删除待支付的订单')
        orders.splice(index, 1)
        return {}
      }
    }
  ]
}

export function batchGiftDemoRoutes(): DemoRoute[] {
  const orders = seedOrders(Math.floor(Date.now() / 1000))
  const state: DemoState = { orders, find: (id) => orders.find((o) => o._id === id) }
  return [...readRoutes(state), ...writeRoutes(state)]
}
