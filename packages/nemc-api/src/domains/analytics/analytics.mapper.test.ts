import { describe, expect, it } from 'vitest'
import {
  toDayParams,
  toDayRows,
  toDaySums,
  toFansParams,
  toFansRows,
  toItemDayRows,
  toPerfParams,
  toPickPage,
  toPickParams,
  toRefundRows,
  toTopItems
} from './analytics.mapper'
import { parseLabels, toHotPage, toNewBoard, toSearchRows } from './rank.mapper'

const range = { from: '2026-11-01', to: '2026-11-07' }

describe('数据分析的请求参数', () => {
  it('日明细用 YYYYMMDD，模组带 is_need_us_rank_data，联机大厅带 mc_type', () => {
    expect(toDayParams('pe', range, ['1', '2'])).toMatchObject({
      platform: 'pe',
      category: 'pe',
      start_date: '20261101',
      end_date: '20261107',
      item_list_str: '1,2',
      is_need_us_rank_data: true,
      mc_type: undefined
    })
    expect(toDayParams('lobby', range, [])).toMatchObject({
      mc_type: '1',
      is_need_us_rank_data: undefined
    })
  })

  it('性能分析的日期是 YYYY-MM-DD', () => {
    expect(toPerfParams(range, ['1'])).toMatchObject({
      start_date: '2026-11-01',
      end_date: '2026-11-07',
      span: 10
    })
  })

  it('对比项：广告用 fuzzy_key，联机大厅不带 scene，关键字非空时不带 scene', () => {
    const q = { keyword: '', start: 0, span: 10, scene: true }
    expect(toPickParams('pe', q)).toMatchObject({ item_name: '', scene: 'data_analysis' })
    expect(toPickParams('adv', { ...q, keyword: '春' })).toEqual({
      start: 0,
      span: 10,
      fuzzy_key: '春',
      scene: undefined
    })
    expect(toPickParams('lobby', q).scene).toBeUndefined()
  })
})

describe('数据分析的响应映射', () => {
  it('日明细：日期加横线，退款率保持小数', () => {
    const [row] = toDayRows({
      data: [{ dateid: '20261117', iid: '1', res_name: '甲', DAU: 860, refund_rate: 0.0125 }]
    })
    expect(row).toMatchObject({ date: '2026-11-17', itemId: '1', itemName: '甲' })
    expect(row?.values.dau).toBe(860)
    expect(row?.values.refundRate).toBe(0.0125)
  })

  it('数据汇总的小写 dau 与每日汇总的 total_ 字段', () => {
    expect(toDayRows({ data: [{ dau: 12 }] })[0]?.values.dau).toBe(12)
    const [sum] = toDaySums({ data: [{ dateid: '20261117', total_cnt_buy: 200, total_dau: 9 }] })
    expect(sum?.values).toMatchObject({ buys: 200, dau: 9 })
  })

  it('粉丝数一次取整个区间的天数', () => {
    expect(toFansParams(range)).toMatchObject({ start: 0, span: 7, start_date: '20261101' })
    expect(toFansParams({ from: '2026-05-01', to: '2026-10-27' }).span).toBe(180)
    expect(toFansParams({ from: 'x', to: 'y' }).span).toBe(10)
  })

  it('开发者账号不读取通行证账号', () => {
    const rows = toFansRows({
      data: [{ dateid: '20261117', developer_id: '9', developer_name: '演示', developer_urs: 'x' }]
    })
    expect(JSON.stringify(rows)).not.toContain('"x"')
    expect(rows[0]).toMatchObject({ itemId: '9', itemName: '演示' })
  })

  it('Top10 兼容 item_list 与 goods_list', () => {
    expect(toTopItems({ goods_list: [{ iid: '2', res_name: '乙' }] })).toEqual([
      { id: '2', name: '乙' }
    ])
  })

  it('单组件：日活的超越比例取 role_play_ratio，缺失为 null', () => {
    const [row] = toItemDayRows({
      data: [{ iid: '1', role_play_ratio: 0.66, star_adjusted: 4.6, avg_first_type_buy: 40 }]
    })
    expect(row?.pass.dau).toBe(0.66)
    expect(row?.pass.buys).toBeNull()
    expect(row?.peer.buys).toBe(40)
    expect(row?.rating).toBe(4.6)
  })

  it('退款与联机大厅商品', () => {
    expect(
      toRefundRows({ data: [{ upload_time_first: 't', refund_reason_rate: 0.6667 }] })[0]
    ).toMatchObject({ uploadTime: 't', reasonRate: 0.6667 })
    expect(toPickPage('lobby', { goods: [{ goods_id: '2', goods_name: '乙' }], count: 1 })).toEqual(
      { items: [{ id: '2', name: '乙' }], total: 1 }
    )
  })
})

describe('作品榜单的映射', () => {
  it('热门飙升：更新日期长度不是 8 时为 null', () => {
    const page = toHotPage({ data: [{ update_dt: '20261110' }, { update_dt: '' }], count: 60 })
    expect(page.items.map((r) => r.updatedAt)).toEqual(['2026-11-10', null])
    expect(page.total).toBe(60)
  })

  it('热门搜索：趋势与七天数据', () => {
    const [row] = toSearchRows({ data: [{ change: 'up', day_buy_role_7: 22 }] })
    expect(row?.trend).toBe('up')
    expect(row?.days).toHaveLength(7)
    expect(row?.days[6]).toBe(22)
  })

  it('新品热门：标签字符串与期数', () => {
    expect(parseLabels('[生存, 冒险, 多人]')).toEqual(['生存', '冒险', '多人'])
    const board = toNewBoard({
      data: [{ week_of_year: 3, start_date: '20261113', end_date: '20261119' }]
    })
    expect(board.period).toEqual({ week: 3, startDate: '2026-11-13', endDate: '2026-11-19' })
    expect(toNewBoard({ data: [] }).period).toBeNull()
  })
})
