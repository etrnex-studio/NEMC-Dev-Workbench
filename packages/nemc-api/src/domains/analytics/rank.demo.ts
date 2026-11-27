import type { DemoRoute } from '../../demo/demo-router'
import { getItemHotWeekRank, getRankList, getRankList_us } from '../../endpoints/endpoints.gen'
import { dateId, parseDay, unit, yesterday } from './analytics-data.demo'

type Row = Record<string, unknown>
type Query = URLSearchParams

const PREFIX = [
  '星海',
  '方块',
  '云端',
  '机械',
  '冒险',
  '宠物',
  '像素',
  '空岛',
  '迷雾',
  '极光',
  '深海',
  '雪原',
  '沙漠',
  '天空',
  '龙脉',
  '霓虹',
  '幻境',
  '古堡',
  '森林',
  '火山'
]
const SUFFIX: Readonly<Record<number, readonly string[]>> = {
  2: ['工坊', '动力', '背包', '助手', '武器库', '家具', '魔法', '载具', '科技', '生物'],
  1: ['遗迹', '小镇', '生存', '跑酷', '解谜', '城堡', '密室', '岛屿', '迷宫', '王国'],
  3: ['柔光', '水彩', '写实', '卡通', '光影', '暗调', '清新', '复古', '高清', '极简'],
  6: ['乱斗', '竞技场', '派对', '躲猫猫', '战争', '生存战', '空岛', '跑酷赛', '建筑赛', '逃脱']
}
const KIND: Readonly<Record<number, string>> = { 2: '模组', 1: '地图', 3: '材质', 6: '大厅' }
const KEYWORDS = [
  '生存',
  '恐怖',
  '光影',
  '枪械',
  '宠物',
  '跑酷',
  '建筑',
  '家具',
  '汽车',
  '魔法',
  '神奇宝贝',
  '火影',
  '海贼',
  '僵尸',
  '城市',
  '农场',
  '空岛',
  '修仙',
  '机甲',
  '恐龙',
  '钢铁侠',
  '地铁',
  '学校',
  '医院',
  '飞机'
]
const LABELS = ['生存', '冒险', '多人', '建筑', '解谜', '休闲', '战斗', '探索', '创造', '剧情']

/** 名称在每个分类内前 60 个不重复。 */
function nameOf(firstType: number, i: number): string {
  const suffix = SUFFIX[firstType] ?? SUFFIX[2] ?? []
  const prefix = PREFIX[i % 20] ?? ''
  return `演示${KIND[firstType] ?? ''}·${prefix}${suffix[(i + Math.floor(i / 20) * 3) % 10] ?? ''}`
}

/** 演示图标：纯色方块的 SVG；部分条目留空以显示占位。 */
function iconOf(seed: number): string {
  const hue = Math.floor(unit(seed) * 360)
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'>` +
    `<rect width='64' height='64' rx='12' fill='hsl(${hue},45%,38%)'/>` +
    `<rect x='18' y='18' width='28' height='28' rx='4' fill='hsl(${hue},55%,66%)'/></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

const firstTypeOf = (q: Query): number => Number(q.get('first_type') ?? 2) || 2

function paged(total: number, q: Query): number[] {
  const start = Number(q.get('start') ?? 0) || 0
  const span = Number(q.get('span') ?? total) || total
  const end = Math.min(total, start + span)
  return Array.from({ length: Math.max(0, end - start) }, (_, k) => start + k)
}

/** 手游免费榜与畅销榜：覆盖上升、下降、不变。 */
function chartRows(q: Query): Row[] {
  const ft = firstTypeOf(q)
  const offset = q.get('type') === 'pe_sell' ? 7 : 0
  return paged(50, q).map((i) => {
    const u = unit(ft * 1000 + offset * 100 + i)
    return {
      rank: i + 1,
      rank_change: u < 0.3 ? 0 : Math.round((u - 0.5) * 8) || 1,
      item_name: nameOf(ft, i + offset),
      sub_type: 200 + ft,
      rank_metric_value: Math.round(90_000 * 0.93 ** i)
    }
  })
}

/** 热门飙升：覆盖新上榜、万人/千人评价、上榜天数、缺图标、缺评分与时长、更新日期无效。 */
function hotRow(ft: number, i: number): Row {
  const u = (k: number) => unit(ft * 977 + i * 13 + k)
  const last = u(1) < 0.15 ? -1 : Math.max(1, i + 1 + Math.round((u(2) - 0.5) * 10))
  return {
    score_rank: i + 1,
    last_rank: last,
    icon_url: i % 4 === 3 ? '' : iconOf(ft * 100 + i),
    res_name: nameOf(ft, i + 3),
    developer_name: `演示开发者${'ABCDEFGH'[i % 8] ?? ''}`,
    first_type: ft,
    avg_role_time: i % 9 === 5 ? null : Math.round(15 + 30 * u(3)),
    type_avg_role_time: 18.4 + ft,
    star_adjusted: i % 11 === 7 ? null : Math.round((3.8 + 1.2 * u(4)) * 10) / 10,
    remark_num: [12_000, 3_500, 860, 1_200, 150][i % 5],
    update_dt: i % 13 === 6 ? '' : dateId(yesterday() - 1 - (i % 20)),
    on_rank_days: i % 3 === 0 ? 0 : 1 + (i % 15),
    cnt_buy: Math.round(5_000 * u(5)),
    create_time: Date.UTC(2026, i % 10, 1)
  }
}

function searchRow(i: number): Row {
  const u = (k: number) => unit(5_000 + i * 7 + k)
  const change = u(1) < 0.33 ? 'up' : u(1) < 0.66 ? 'down' : ''
  const days = Object.fromEntries(
    [1, 2, 3, 4, 5, 6, 7].map((d) => [
      `day_buy_role_${d}`,
      Math.round(100 + 60 * Math.sin((d + i) / 2) + 40 * u(d + 1))
    ])
  )
  return {
    rank: i + 1,
    change,
    rank_change: change === '' ? 0 : 1 + Math.floor(u(9) * 5),
    content: `${KEYWORDS[i % KEYWORDS.length] ?? ''}${i >= KEYWORDS.length ? '模组' : ''}`,
    last_rank: u(10) < 0.1 ? -1 : Math.max(1, i + 1 + Math.round((u(11) - 0.5) * 8)),
    ...days,
    hot_search_value: i === 49 ? null : Math.round(0.95 * 0.96 ** i * 1000) / 1000
  }
}

const DOWNLOADS = [1_250_000, 230_000, 76_000, 32_000, 8_600, 2_400, 980, 450]

/** 新品热门：期数取自 dateid（该期结束日），每期 20 个。 */
function newRows(q: Query): Row[] {
  const end = parseDay(q.get('dateid'))
  if (Number.isNaN(end)) return []
  const ft = firstTypeOf(q)
  const date = new Date(end * 86_400_000)
  const dayOfYear = end - Math.round(Date.UTC(date.getUTCFullYear(), 0, 1) / 86_400_000) + 1
  return Array.from({ length: 20 }, (_, i) => {
    const u = (k: number) => unit(end * 31 + ft * 7 + i * 3 + k)
    const labels = [0, 1, 2, 3].map((k) => LABELS[Math.floor(u(k) * LABELS.length)] ?? '')
    return {
      week_of_year: Math.ceil(dayOfYear / 7),
      start_date: dateId(end - 6),
      end_date: dateId(end),
      icon_url: i % 5 === 4 ? '' : iconOf(end + i),
      res_name: nameOf(ft, (i + end) % 60),
      developer_name: `演示开发者${'ABCDEFGH'[i % 8] ?? ''}`,
      star_adjusted: Math.round((3.6 + 1.4 * u(5)) * 100) / 100,
      cnt_buy_this: DOWNLOADS[i % DOWNLOADS.length],
      avg_role_time: Math.round(10 + 30 * u(6)),
      label: `[${[...new Set(labels)].join(', ')}]`
    }
  })
}

/** 作品榜单的演示数据。 */
export function rankDemoRoutes(): DemoRoute[] {
  return [
    {
      method: 'GET',
      path: getRankList.path(),
      handle: ({ query }) => ({ data: chartRows(query) })
    },
    {
      method: 'GET',
      path: getRankList_us.path(),
      handle: ({ query }) => {
        if (query.get('type') === 'hot_search') {
          return { data: paged(50, query).map(searchRow), count: 50 }
        }
        const ft = firstTypeOf(query)
        return { data: paged(60, query).map((i) => hotRow(ft, i)), count: 60 }
      }
    },
    {
      method: 'GET',
      path: getItemHotWeekRank.path(),
      handle: ({ query }) => ({ data: newRows(query) })
    }
  ]
}
