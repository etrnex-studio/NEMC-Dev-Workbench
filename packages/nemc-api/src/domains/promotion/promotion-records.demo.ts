/** 推广位演示平台的初始数据：几条覆盖各种状态的申请，以及可搜索的演示作品。 */
import { readNumber, readString } from '../../mapping/read'

export type Row = Record<string, unknown> & { application_id: string; status: string }

export interface State {
  deposit: number
  applications: Row[]
  seq: number
}

const WEEK = 7 * 86_400

/** 本周一 0 点（本地时间）往后 n 周的秒级时间戳。 */
export function weekStart(n: number): number {
  const d = new Date()
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7))
  return Math.floor(monday.getTime() / 1000) + n * WEEK
}

const POSITION_NAME: Readonly<Record<string, string>> = {
  '1': 'gamecenter',
  '2': 'gamecenter',
  '3': 'wonderfulworld',
  '4': 'wonderfulworld',
  '6': 'resourcecenter',
  '7': 'resourcecenter',
  '8': 'popupwindow',
  '9': 'popupwindow',
  '11': 'componentcenter',
  '12': 'hotitem_new_game',
  '13': 'hotitem_activity',
  '14': 'fansplateform'
}
const AUCTION_POSITIONS = new Set(['2', '4', '7', '9'])
const PE_POSITIONS = new Set(['6', '7'])

export const CONTENT: Readonly<Record<string, [string, string, string][]>> = {
  comp: [
    ['4630101', '星露农场（电脑版）', ''],
    ['4630102', '方块厨房（电脑版）', ''],
    ['4630103', '远古遗迹', '该作品已下架']
  ],
  multi: [
    ['4630201', '天空之城网络服', ''],
    ['4630202', '像素派对网络服', '']
  ],
  pe: [
    ['4630001', '星露农场', ''],
    ['4630002', '方块厨房', '']
  ],
  pe_multi: [['4630301', '天空之城（手机版）', '']]
}

/** 演示素材：纯色块加文字的 SVG，避免引用任何真实素材。 */
const DEMO_MATERIAL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="1082" height="300"><rect width="1082" height="300" fill="#2f6db5"/>' +
    '<text x="60" y="175" font-family="sans-serif" font-size="64" font-weight="700" fill="#fff">演示轮播图</text></svg>'
)}`

export function row(state: State, fields: Record<string, unknown>): Row {
  state.seq += 1
  const position = readString(fields['position_id'])
  return {
    application_id: `PA${1000 + state.seq}`,
    // 申请时间取展示周之前 5 天，不晚于现在，让往期模板能按时间区分
    apply_time: Math.min(
      Math.floor(Date.now() / 1000),
      readNumber(fields['start_time']) - 5 * 86_400
    ),
    end_time: readNumber(fields['start_time']) + WEEK - 1,
    position_name: POSITION_NAME[position] ?? '',
    platform: PE_POSITIONS.has(position) ? 'pe' : 'pc',
    type: AUCTION_POSITIONS.has(position) ? 'auction' : 'apply',
    status: 'reviewing_1',
    win: false,
    apply_to_auction: false,
    have_used_data: false,
    invoice_status: '',
    activity: '<p>周末全服双倍掉落</p>',
    feature: '<p>原创玩法：方块经营</p>',
    update: '<p>新增 20 种作物</p>',
    explanation: '',
    extra: '',
    channel: DEMO_MATERIAL,
    ...itemOf(readString(fields['item_name'])),
    ...fields
  }
}

/** 按名称找到演示作品，让修改申请能带出原来的作品。 */
function itemOf(name: string): Record<string, string> {
  for (const [category, list] of Object.entries(CONTENT)) {
    const found = list.find(([, itemName]) => itemName === name)
    if (found) return { item_id: found[0], item_category: category }
  }
  return {}
}

/** 申请记录：覆盖审核中、待更正、替补队列、展示中、展示完成、已过期等状态。 */
const applyRows = (): Record<string, unknown>[] => [
  {
    position_id: '3',
    start_time: weekStart(2),
    item_name: '星露农场（电脑版）',
    status: 'reviewing_1'
  },
  {
    position_id: '1',
    start_time: weekStart(3),
    item_name: '天空之城网络服',
    status: 'reviewing',
    activity: '<p>冬季版本上线，登录送限定坐骑</p>',
    update: '<p>新增雪原地图与 3 个副本</p>'
  },
  {
    position_id: '3',
    start_time: weekStart(3),
    item_name: '方块厨房（电脑版）',
    status: 'unselected',
    apply_to_auction: true
  },
  {
    position_id: '6',
    start_time: weekStart(2),
    item_name: '星露农场',
    status: 'to_modify',
    explanation: '轮播图中出现英文，请修改后重新提交。'
  },
  {
    position_id: '1',
    start_time: weekStart(-2),
    item_name: '天空之城网络服',
    status: 'ready',
    have_used_data: true,
    used_desc: '演示数据：曝光与点击占比按推广周内的全部入口统计。'
  },
  {
    position_id: '14',
    start_time: weekStart(-3),
    item_name: '方块厨房（电脑版）',
    status: 'ready',
    push_title: '周末限时活动',
    push_content: '本周末全服双倍掉落，快来体验！'
  }
]

/** 竞拍记录：待支付、展示中（可申请发票）、竞拍失败。 */
const auctionRows = (): Record<string, unknown>[] => [
  {
    position_id: '2',
    start_time: weekStart(1),
    item_name: '天空之城网络服',
    status: 'payable',
    bid: 3200,
    win: true
  },
  {
    position_id: '4',
    start_time: weekStart(0),
    item_name: '方块厨房（电脑版）',
    status: 'ready',
    win: true,
    bid: 2600,
    invoice_status: '申请发票'
  },
  {
    position_id: '9',
    start_time: weekStart(-1),
    item_name: '像素派对网络服',
    status: 'auction_fail',
    bid: 800
  }
]

export function seed(state: State): void {
  for (const fields of [...applyRows(), ...auctionRows()])
    state.applications.push(row(state, fields))
}
