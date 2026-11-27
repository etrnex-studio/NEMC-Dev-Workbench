import { describe, expect, it } from 'vitest'
import {
  readDateValue,
  toAdvPage,
  toApplyBody,
  toInstructions,
  toListParams,
  toOrderEvents,
  toOrders,
  toOrdersParams,
  toSettlementAccount,
  toUsageCostVisible
} from './income.mapper'
import { toSettlementDetail, toSettlementPage } from './settlement.mapper'

describe('收益查看列表', () => {
  it('排序列换成平台字段，空值不发送', () => {
    expect(
      toListParams({
        start: 20,
        span: 10,
        sort: 'createdAt',
        order: 'ASC',
        itemId: ' ',
        itemName: '甲'
      })
    ).toEqual({
      start: 20,
      span: 10,
      sort: 'create_time',
      order: 'ASC',
      item_id: undefined,
      item_name: '甲',
      fuzzy_key: undefined
    })
  })

  it('广告收益：开始时间秒转毫秒，价值与收益为 0 时记为暂未计算', () => {
    const page = toAdvPage({
      data: [
        {
          item_id: 1,
          item_name: '计划',
          adv_start_time: 1761926400,
          data_month: '202610',
          month_watch_times: 52000,
          month_down_times: 800,
          month_cpm_value: 0,
          month_income: 624.5
        }
      ],
      count: 3
    })
    expect(page).toEqual({
      total: 3,
      items: [
        {
          itemId: '1',
          itemName: '计划',
          startedAt: 1761926400000,
          month: '202610',
          watchTimes: 52000,
          downloadTimes: 800,
          cpmValue: null,
          income: 624.5
        }
      ]
    })
  })

  it('create_time 按毫秒或日期文本理解', () => {
    expect(readDateValue(1735689600000)).toBe(1735689600000)
    expect(readDateValue('1735689600000')).toBe(1735689600000)
    expect(readDateValue('2026-01-01T00:00:00Z')).toBe(Date.UTC(2026, 0, 1))
    expect(readDateValue('')).toBeNull()
    expect(readDateValue('not a date')).toBeNull()
  })

  it('秒级时间戳换成毫秒，8 位数字按本地日期', () => {
    expect(readDateValue(1735689600)).toBe(1735689600000)
    expect(readDateValue('1735689600')).toBe(1735689600000)
    expect(readDateValue('20261120')).toBe(new Date(2026, 10, 20).getTime())
  })
})

describe('收益统计', () => {
  it('起止时间：起始日 0 点、结束日次日 0 点减 1 毫秒，转 ISO 8601', () => {
    const from = new Date(2026, 10, 1).getTime()
    const to = new Date(2026, 10, 3).getTime()
    const params = toOrdersParams('pe', { from, to, refundStatus: 309, orderId: 'X' })
    expect(params).toEqual({
      begin_time: new Date(from).toISOString(),
      end_time: new Date(new Date(2026, 10, 4).getTime() - 1).toISOString(),
      refund_status: 309
    })
  })

  it('联机大厅的四个筛选只在非空时发送', () => {
    const params = toOrdersParams('lobby', {
      from: 0,
      to: 0,
      orderId: 'DEMO-1',
      playerId: '',
      nickname: ' 玩家 ',
      productName: undefined
    })
    expect(params).toMatchObject({
      app_orderid: 'DEMO-1',
      app_uid: undefined,
      nickname: '玩家',
      product_name: undefined
    })
  })

  it('订单字段：钻石与绿宝石、不限购、分成金额缺失', () => {
    const result = toOrders({
      orders: [
        {
          app_orderid: 'DEMO-0001',
          create_time: 1763337600000,
          ship_time: '2026-11-17 08:00:00',
          app_uid: 50000001,
          price_type: 'diamond',
          price: 30,
          discount: '无折扣',
          purchase_limit: -1,
          share_rate: '70%',
          point: 30,
          point_type: '钻石',
          refund_status: '正常',
          share_diamonds: 21,
          product_name: '演示礼包'
        },
        { point: '200', point_type: '绿宝石', purchase_limit: '' }
      ],
      count: 2,
      total_diamonds: 30,
      total_points: '200'
    })
    expect(result.total).toBe(2)
    expect(result.totalPoints).toBe(200)
    expect(result.orders[0]).toMatchObject({
      playerId: '50000001',
      purchaseLimit: -1,
      currency: 'diamond',
      shareAmount: 21,
      shippedAt: Date.parse('2026-11-17 08:00:00')
    })
    expect(result.orders[1]).toMatchObject({
      currency: 'emerald',
      amount: 200,
      purchaseLimit: null,
      shareAmount: null,
      shareRate: ''
    })
  })

  it('订单状态：文案原样保留，并按是否退款分类', () => {
    const orders = toOrders({
      orders: ['正常', '退款中', '已退款', ''].map((refund_status) => ({ refund_status }))
    }).orders
    expect(orders.map((o) => [o.refundStatus, o.refundState])).toEqual([
      ['正常', 'normal'],
      ['退款中', 'refunding'],
      ['已退款', 'refunded'],
      ['', 'normal']
    ])
  })

  it('订单事件：秒转毫秒，空时间为没有发生记录', () => {
    expect(
      toOrderEvents({
        data: [
          { event_name: '支付', time: 1763337600 },
          { event_name: '退款', time: null }
        ]
      })
    ).toEqual([
      { name: '支付', at: 1763337600000 },
      { name: '退款', at: null }
    ])
  })
})

describe('运营配置与账号标记', () => {
  it('结算说明来自 JSON 字符串中的 desc；格式错误时为空', () => {
    expect(
      toInstructions({
        personal_income_tax_desc: '{"desc":"<p>说明</p>"}',
        order_introduction: '<p>订单</p>'
      })
    ).toEqual({ settlementHtml: '<p>说明</p>', ordersHtml: '<p>订单</p>' })
    expect(toInstructions({ personal_income_tax_desc: '{bad' }).settlementHtml).toBe('')
  })

  it('网络服预估用量成本开关', () => {
    expect(toUsageCostVisible({ month_usage_cost: '1' })).toBe(true)
    expect(toUsageCostVisible({ month_usage_cost: '0' })).toBe(false)
    expect(toUsageCostVisible({})).toBe(false)
  })

  it('只读取结算标记，人身与收款信息不出现', () => {
    const account = toSettlementAccount({
      agreement: { bonus_agreement: 1 },
      urs_in_income_white_list: true,
      is_oversea: false,
      income_info_review: 'need_update_income_info',
      urs: 'dev@example.invalid',
      real_name: '某某',
      card_no: '6222000000000000'
    })
    expect(account).toEqual({
      agreementRequired: true,
      whitelisted: true,
      oversea: false,
      infoReview: 'needUpdate'
    })
  })
})

describe('收益结算', () => {
  const pe = {
    data_month: '202610',
    platform: 'pe',
    _id: 'a',
    income: '1520.00',
    available_income: '2310.50',
    available_detail: [{ data_month: '202609', income: '790.50' }],
    refund_detail: [{ item_id: '10000001', refund_diamond: '12.00' }],
    status: 'init',
    settle_status: 0,
    type: 'individual_owned',
    total_diamond: 260000,
    tax: ''
  }

  it('每月每平台一行，按月合并；非 pe 都算电脑端，缺的一侧为 null', () => {
    const page = toSettlementPage({
      incomes: [
        pe,
        { data_month: '202610', platform: 'pc', _id: 'b', status: 'fail', settle_status: 5 },
        { data_month: '202609', platform: 'pe', _id: 'c', status: 'weird', type: 'x' }
      ],
      count: 3
    })
    expect(page.total).toBe(3)
    expect(page.items.map((m) => [m.month, m.pe?.id ?? null, m.pc?.id ?? null])).toEqual([
      ['202610', 'a', 'b'],
      ['202609', 'c', null]
    ])
    const cell = page.items[0]?.pe
    expect(cell).toMatchObject({
      income: 1520,
      availableIncome: 2310.5,
      availableDetail: [{ month: '202609', income: 790.5 }],
      refunds: [{ itemId: '10000001', amount: 12 }],
      tax: null,
      invoiceMethod: 'individual_owned'
    })
    expect(page.items[1]?.pe).toMatchObject({ status: 'other', invoiceMethod: '' })
  })

  it('结算详情不读取实名、供应商、银行与卡号', () => {
    const detail = toSettlementDetail({
      total_diamond: 260000,
      income: '1520.00',
      tax: '120.00',
      tax_income: '1400.00',
      type: 'individual_owned',
      real_name: '某某',
      provider_name: '某公司',
      bank: '某银行',
      card_no: '6222 **** **** 0000',
      tech_service_fee: 0,
      correct_tax_income: ''
    })
    expect(detail).toMatchObject({ income: 1520, taxIncome: 1400, techServiceFee: 0 })
    expect(detail.correctTaxIncome).toBeNull()
    const text = JSON.stringify(detail)
    for (const secret of ['某某', '某公司', '某银行', '6222']) expect(text).not.toContain(secret)
  })

  it('需要发票时才带 invoice 字段', () => {
    expect(toApplyBody('a', [])).toEqual({ income_id: ['a'] })
    expect(toApplyBody('a', [{ name: 'f.pdf', url: 'https://x/f.pdf', uploadedAt: 9 }])).toEqual({
      income_id: ['a'],
      invoice: [{ name: 'f.pdf', url: 'https://x/f.pdf', _t: 9 }]
    })
  })
})
