import { pass, reject, type DemoRoute } from '../../demo/demo-router'
import {
  getApplyContent,
  getAuctionHistoryData,
  getDataReport,
  getMyApplyList,
  getPositon,
  getSwitch,
  payAuction,
  postApplyInvoice,
  postApplyToAuction,
  postAuctionDeposit,
  postDepositCreate,
  postHotItemApply,
  promotionCanApply,
  promotionCanAuction,
  promotionPositionApply,
  promotionPositionDetail,
  refundDeposit,
  updateApplyRecord,
  updateHotItemApply
} from '../../endpoints/endpoints.gen'
import { asRecord, readNumber, readString } from '../../mapping/read'
import { CONTENT, row, seed, weekStart, type Row, type State } from './promotion-records.demo'
import { PROMOTION_SLOTS } from './slots'

const slots = Object.values(PROMOTION_SLOTS)
const PE_POSITIONS = new Set(slots.filter((s) => s.platform === 'pe').map((s) => s.applyPositionId))
const NO_IMAGE = new Set(slots.filter((s) => s.image === null).map((s) => s.applyPositionId))

function eligibility(mode: 'apply' | 'auction') {
  const weeks = [2, 3, 4].map(weekStart)
  const blocked = mode === 'apply' ? '开发者近3周内有申请过' : '开发者能力贡献等级不够'
  return {
    permit: Object.fromEntries(weeks.map((w, i) => [w, i !== 1])),
    reason: Object.fromEntries(weeks.map((w, i) => [w, i === 1 ? blocked : ''])),
    recent_records: Object.fromEntries(weeks.map((w, i) => [w, mode === 'apply' && i === 1])),
    ...(mode === 'auction' ? { can_pay_deposit: true } : {})
  }
}

function configRoutes(): DemoRoute[] {
  return [
    {
      method: 'GET',
      path: getSwitch.path(),
      handle: () => ({
        pc_auction: true,
        pe_auction: true,
        pc_component: true,
        pc_hot_item: true,
        show_diamond_content: true,
        user: { limit: {} }
      })
    },
    {
      method: 'GET',
      path: getPositon.path(),
      handle: () => ({
        positions: ['1', '2', '3', '4', '6', '7', '8', '9', '11', '13', '14'].map((id) => ({
          id,
          deposit: 500,
          starting_price: 500,
          ending_price: 20_000,
          bid_instruction: '出价为整数，竞拍结束后按出价从高到低排序，排名靠前的获得推广位。'
        }))
      })
    },
    { method: 'GET', path: promotionCanApply.path(':target'), handle: () => eligibility('apply') },
    {
      method: 'GET',
      path: promotionCanAuction.path(':target'),
      handle: () => eligibility('auction')
    },
    {
      method: 'GET',
      path: getApplyContent.path(':category'),
      handle: ({ params, query }) => {
        if (query.get('scene') !== 'promotion_banner') return pass()
        const keyword = query.get('item_name') ?? ''
        const items = (CONTENT[params['category'] ?? ''] ?? []).filter(([, name]) =>
          name.includes(keyword)
        )
        return {
          count: items.length,
          item: items.map(([item_id, item_name, reject_reason]) => ({
            item_id,
            item_name,
            reject_reason
          }))
        }
      }
    }
  ]
}

const page = (rows: Row[], query: URLSearchParams) => {
  const start = Number(query.get('start') ?? 0)
  return {
    applications: rows.slice(start, start + Number(query.get('span') ?? 10)),
    count: rows.length
  }
}

function listRoutes(state: State): DemoRoute[] {
  return [
    {
      method: 'GET',
      path: promotionPositionDetail.path(),
      handle: ({ query }) => {
        const others: Row[] = [
          {
            application_id: 'X1',
            status: 'ready',
            user_name: '像素工作室',
            item_name: '海底王国',
            bid: 2600,
            win: true,
            invoice_status: '已开票'
          },
          {
            application_id: 'X2',
            status: 'ready',
            user_name: '方块实验室',
            item_name: '机械纪元',
            bid: 1800
          }
        ]
        const mine = state.applications.filter(
          (a) =>
            a['position_id'] === query.get('position_id') &&
            String(a['start_time']) === query.get('start_time')
        )
        return page([...mine.map((a) => ({ ...a, user_name: '演示开发者' })), ...others], query)
      }
    },
    {
      method: 'GET',
      path: getMyApplyList.path(),
      handle: ({ query }) =>
        page(
          state.applications.filter(
            (a) => a['platform'] === query.get('platform') && a['type'] === query.get('type')
          ),
          query
        )
    }
  ]
}

function reportRoutes(state: State): DemoRoute[] {
  return [
    {
      method: 'GET',
      path: getDataReport.path(':id'),
      handle: ({ params }) => {
        const a = state.applications.find((x) => x.application_id === params['id'])
        return a
          ? {
              item_name: a['item_name'],
              start_time: a['start_time'],
              end_time: a['end_time'],
              diamond: 12_480,
              show_rate: 36,
              click_rate: 42
            }
          : reject('not_found', '申请不存在')
      }
    },
    {
      method: 'GET',
      path: getAuctionHistoryData.path(':position'),
      handle: () => ({
        data: [-1, -2, -3, -4].map((n, i) => ({ start_time: weekStart(n), bid: 2800 - i * 300 })),
        count: 4
      })
    }
  ]
}

function applicationRoutes(state: State): DemoRoute[] {
  const find = (id: string | undefined) => state.applications.find((a) => a.application_id === id)
  const create = (body: unknown) => {
    const b = asRecord(body)
    // 与真实平台一致：手机版推广位看 pe_channel，电脑版看 channel，近期推荐没有素材
    const position = readString(b['position_id'])
    const image = PE_POSITIONS.has(position) ? b['pe_channel'] : b['channel']
    if (!NO_IMAGE.has(position) && !readString(image)) return reject('fail', '请上传banner图片')
    const repeat = state.applications.some(
      (a) => a['position_id'] === b['position_id'] && a['start_time'] === b['start_time']
    )
    if (repeat && b['is_check'] !== true) return { repeat_application: true }
    const content = Object.values(CONTENT)
      .flat()
      .find(([id]) => id === b['item_id'])
    state.applications.unshift(
      row(state, {
        ...b,
        item_name: content?.[1] ?? '',
        status: b['bid'] === undefined ? 'reviewing_1' : 'reviewing'
      })
    )
    return { repeat_application: false }
  }
  const modify = ({ params, body }: { params: Record<string, string>; body: unknown }) => {
    const a = find(params['id'])
    if (!a) return reject('not_found', '申请不存在')
    Object.assign(a, asRecord(body), { status: a.status === 'to_modify' ? 'reviewing' : a.status })
    return {}
  }
  return [
    { method: 'POST', path: promotionPositionApply.path(), handle: ({ body }) => create(body) },
    { method: 'PUT', path: updateApplyRecord.path(':id'), handle: modify },
    { method: 'POST', path: postHotItemApply.path(), handle: ({ body }) => create(body) },
    { method: 'PUT', path: updateHotItemApply.path(':id'), handle: modify },
    {
      method: 'POST',
      path: postApplyToAuction.path(':id'),
      handle: ({ params, body }) => {
        const a = find(params['id'])
        if (!a?.['apply_to_auction']) return reject('status_error', '该申请不能转为竞拍')
        Object.assign(a, {
          bid: asRecord(body)['bid'],
          apply_to_auction: false,
          type: 'auction',
          status: 'reviewing'
        })
        return {}
      }
    }
  ]
}

function moneyRoutes(state: State): DemoRoute[] {
  const bill = () => ({ bill_id: `BILL${Date.now()}` })
  return [
    {
      method: 'POST',
      path: postAuctionDeposit.path(),
      handle: ({ body }) => {
        // 演示：下单即视为已支付
        state.deposit = readNumber(asRecord(body)['money'])
        return bill()
      }
    },
    { method: 'POST', path: postDepositCreate.path(), handle: bill },
    {
      method: 'POST',
      path: payAuction.path(),
      handle: ({ body }) => {
        const a = state.applications.find(
          (x) => x.application_id === readString(asRecord(body)['application_id'])
        )
        if (a?.status !== 'payable') return reject('status_error', '该竞拍不在待支付状态')
        a.status = 'ready'
        return bill()
      }
    },
    {
      method: 'POST',
      path: refundDeposit.path(),
      handle: () => {
        if (state.deposit <= 0) return reject('no_deposit', '没有可退回的保证金')
        state.deposit = 0
        return {}
      }
    },
    {
      method: 'POST',
      path: postApplyInvoice.path(),
      handle: ({ body }) => {
        const a = state.applications.find(
          (x) => x.application_id === readString(asRecord(body)['application_id'])
        )
        if (!a) return reject('not_found', '申请不存在')
        a['invoice_status'] = 'applied'
        return {}
      }
    }
  ]
}

/** 推广位演示；userInfo 供 users/me 合并 promotion_banner_user_info。 */
export function promotionDemo() {
  const state: State = { deposit: 0, applications: [], seq: 0 }
  seed(state)
  return {
    routes: [
      ...configRoutes(),
      ...listRoutes(state),
      ...reportRoutes(state),
      ...applicationRoutes(state),
      ...moneyRoutes(state)
    ],
    userInfo: () => ({
      promotion_banner_user_info: {
        deposit: state.deposit,
        refund_deposit_vaild: state.deposit > 0
      }
    })
  }
}
