/** 数据分析扩展只读工具：平台作品榜单（免费/畅销/热门/热搜/新品）与愿望单逐日趋势。 */
import { z } from 'zod'
import { isOk, mapOk } from '@workbench/shared'
import { RANGE_RULES } from '../../../../../shared/analytics-rules'
import { defineTool } from '../define'
import { itemId } from '../platform/platform.tools'
import { dateArg, localDay, resolveRange } from './stats-range'

const category = z
  .enum(['mod', 'map', 'texture', 'lobby'])
  .default('mod')
  .describe('类别：mod 模组（默认）、map 地图、texture 材质、lobby 联机大厅')

export const statsRank = defineTool({
  name: 'stats_rank',
  group: 'data',
  risk: 'read',
  title: '作品榜单与热搜',
  description:
    '读取手机版平台榜单：free 免费榜、paid 畅销榜、hot 热门榜、search 热搜词榜、new 新品热门榜（date 可传 YYYY-MM-DD，默认昨天）。',
  input: {
    kind: z.enum(['free', 'paid', 'hot', 'search', 'new']).default('free').describe('榜单类型'),
    category,
    date: dateArg.describe('新品榜（new）使用的日期 YYYY-MM-DD；省略为昨天'),
    start: z.number().int().min(0).max(500).default(0).describe('hot / search 榜单分页起始偏移')
  },
  async run(args, { call }) {
    if (args.kind === 'free' || args.kind === 'paid') {
      return call('rank:chart', { board: args.kind, category: args.category })
    }
    if (args.kind === 'hot') return call('rank:hot', { category: args.category, start: args.start })
    if (args.kind === 'search') return call('rank:search', { start: args.start })
    return call('rank:new', { category: args.category, date: args.date ?? localDay(-1) })
  }
})

export const statsWishlist = defineTool({
  name: 'stats_wishlist',
  group: 'data',
  risk: 'read',
  title: '愿望单趋势',
  description: `读取组件的每日愿望单数据趋势（默认最近 7 天，最多 ${RANGE_RULES.track.maxDays} 天；省略 itemIds 时自动取默认 Top10 组件）。数据截至昨天。`,
  input: {
    itemIds: z.array(itemId).max(10).default([]).describe('组件 ID 列表；空时自动取默认 Top10'),
    from: dateArg.describe('开始日期 YYYY-MM-DD'),
    to: dateArg.describe('结束日期 YYYY-MM-DD')
  },
  async run(args, { call }) {
    const range = resolveRange(args, RANGE_RULES.track, { defaultDays: 7 })
    if (!isOk(range)) return range
    let ids = args.itemIds
    if (ids.length === 0) {
      const defaults = await call('analytics:wishlist-defaults', { date: range.value.to })
      if (!isOk(defaults)) return defaults
      ids = defaults.value.slice(0, 10).map((d) => d.id)
    }
    if (ids.length === 0)
      return mapOk(
        await call('analytics:wishlist', { range: range.value, itemIds: [] }),
        (rows) => ({ range: range.value, rows })
      )
    return mapOk(
      await call('analytics:wishlist', { range: range.value, itemIds: ids }),
      (rows) => ({
        range: range.value,
        itemIds: ids,
        rows
      })
    )
  }
})
