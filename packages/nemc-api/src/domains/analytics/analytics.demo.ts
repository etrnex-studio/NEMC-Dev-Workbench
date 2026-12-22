import { pass, type DemoRoute } from '../../demo/demo-router'
import {
  getAdvPlanList,
  getDay_summary,
  getDayAnalysis,
  getDaySumAnalysis,
  getDayTopN,
  getFansData,
  getGoodsInfo,
  getMonthAnalysis,
  getPEPerformance,
  getRefundDayAnalysis,
  getTableList
} from '../../endpoints/endpoints.gen'
import {
  DEMO_ADV_PLANS,
  DEMO_DEVELOPER,
  DEMO_GOODS,
  DEMO_MODS,
  dateId,
  daysIn,
  demoResource,
  fansDay,
  itemExtras,
  parseDay,
  peerDay,
  type DemoResource
} from './analytics-data.demo'
import {
  dayRows,
  daySumRows,
  monthRows,
  perfRows,
  refundRows,
  topRows,
  type DemoKind
} from './analytics-records.demo'
import { rankDemoRoutes } from './rank.demo'

type Query = URLSearchParams

const SEGMENTS: readonly { segment: string; kind: DemoKind; list: readonly DemoResource[] }[] = [
  { segment: '/', kind: 'mod', list: DEMO_MODS },
  { segment: '/adv/', kind: 'adv', list: DEMO_ADV_PLANS },
  { segment: '/goods/', kind: 'goods', list: DEMO_GOODS }
]

const rangeOf = (q: Query): [number, number] => [
  parseDay(q.get('start_date')),
  parseDay(q.get('end_date'))
]

const daysOf = (q: Query, windowDays?: number): number[] => {
  const [from, to] = rangeOf(q)
  return Number.isNaN(from) || Number.isNaN(to) ? [] : daysIn(from, to, windowDays)
}

/** item_list_str 为空时返回全部资源；不认识的 ID 按 ID 生成数据。 */
function selected(list: readonly DemoResource[], q: Query): readonly DemoResource[] {
  const ids = (q.get('item_list_str') ?? '').split(',').filter(Boolean)
  return ids.length === 0 ? list : ids.map((id) => demoResource(list, id))
}

function paged<T>(rows: readonly T[], q: Query): T[] {
  const start = Number(q.get('start') ?? 0) || 0
  const span = Number(q.get('span') ?? rows.length) || rows.length
  return rows.slice(start, start + span)
}

/** 单组件请求（只有一个资源且需要同类数据）另附评分、超越比例与 iid 为 avg 的均值行。 */
function modDetail(q: Query) {
  const items = selected(DEMO_MODS, q)
  const days = daysOf(q)
  const rows = dayRows('mod', items, days)
  if (q.get('is_need_us_rank_data') !== 'true' || items.length !== 1) return rows
  const item = items[0] as DemoResource
  const own = rows.map((row, i) => ({ ...row, ...itemExtras(item, days[i] ?? 0) }))
  const peers = days.map((day) => ({ dateid: dateId(day), iid: 'avg', ...peerDay(day) }))
  return [...own, ...peers]
}

function segmentRoutes(): DemoRoute[] {
  return SEGMENTS.flatMap(({ segment, kind, list }): DemoRoute[] => [
    {
      method: 'GET',
      path: getDayAnalysis.path(segment),
      handle: ({ query }) => ({
        data: paged(
          kind === 'mod' ? modDetail(query) : dayRows(kind, selected(list, query), daysOf(query)),
          query
        )
      })
    },
    {
      method: 'GET',
      path: getDaySumAnalysis.path(segment),
      handle: ({ query }) => ({ data: daySumRows(kind, list, daysOf(query)) })
    },
    {
      method: 'GET',
      path: getDayTopN.path(segment),
      handle: ({ query }) => {
        const rows = topRows(kind, list, {
          from: parseDay(query.get('dateid')),
          sort: query.get('sort') ?? 'cnt_buy'
        })
        return kind === 'goods' ? { goods_list: rows } : { item_list: rows }
      }
    },
    {
      method: 'GET',
      path: getMonthAnalysis.path(segment),
      handle: ({ query }) => ({ data: paged(monthRows(kind, list, rangeOf(query)), query) })
    }
  ])
}

const search = <T extends DemoResource>(list: readonly T[], keyword: string | null) =>
  list.filter((r) => r.name.includes(keyword ?? ''))

function pickRoutes(): DemoRoute[] {
  return [
    {
      method: 'GET',
      path: getTableList.path('pe'),
      handle: ({ query }) => {
        if (query.has('pri_type[]')) return pass()
        if (query.get('scene') !== 'data_analysis' && !query.has('item_name')) return pass()
        const found = search(DEMO_MODS, query.get('item_name'))
        const item = found.map((r, i) => ({
          item_id: r.id,
          item_name: r.name,
          create_time: Date.UTC(2026, i % 9, 10)
        }))
        return { item: paged(item, query), count: found.length }
      }
    },
    {
      method: 'GET',
      path: getAdvPlanList.path(),
      handle: ({ query }) => {
        const found = search(DEMO_ADV_PLANS, query.get('fuzzy_key'))
        const item = found.map((r) => ({ item_id: r.id, item_name: r.name }))
        return { item: paged(item, query), count: found.length }
      }
    },
    {
      method: 'GET',
      path: getGoodsInfo.path('pe'),
      handle: ({ query }) => {
        const found = search(DEMO_GOODS, query.get('item_name'))
        const goods = found.map((r) => ({ goods_id: r.id, goods_name: r.name }))
        return { goods: paged(goods, query), count: found.length }
      }
    }
  ]
}

// 数据分析开关（is_show）与红点由社区区域的演示数据应答，这里不重复注册
function modRoutes(): DemoRoute[] {
  return [
    {
      method: 'GET',
      path: getFansData.path('/day_fans_detail/'),
      handle: ({ query }) => {
        const rows = daysOf(query).map((day) => ({
          dateid: dateId(day),
          developer_id: DEMO_DEVELOPER.id,
          developer_name: DEMO_DEVELOPER.name,
          cnt_role: fansDay(day)
        }))
        return { data: paged(rows, query) }
      }
    },
    {
      method: 'GET',
      path: getDay_summary.path(),
      handle: ({ query }) => ({ data: lowerDau(dayRows('mod', DEMO_MODS, daysOf(query))) })
    },
    {
      method: 'GET',
      path: getRefundDayAnalysis.path(),
      handle: ({ query }) => ({
        data: paged(refundRows(selected(DEMO_MODS, query), daysOf(query)), query)
      })
    },
    {
      method: 'GET',
      path: getPEPerformance.path(),
      // 性能数据只保留最近 8 天；平台是否按 span 截断不确定，演示不截断
      handle: ({ query }) => ({ data: perfRows(selected(DEMO_MODS, query), daysOf(query, 8)) })
    }
  ]
}

/** 数据汇总接口的日活字段是小写 dau。 */
const lowerDau = (rows: Record<string, unknown>[]) =>
  rows.map(({ DAU, ...rest }) => ({ ...rest, dau: DAU }))

/** 数据分析与作品榜单的演示数据：近 90 天的确定性虚构数据。 */
export function analyticsDemoRoutes(): DemoRoute[] {
  return [...modRoutes(), ...segmentRoutes(), ...pickRoutes(), ...rankDemoRoutes()]
}
