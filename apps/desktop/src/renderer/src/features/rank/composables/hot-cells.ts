import { h, type VNodeChild } from 'vue'
import { NTag } from 'naive-ui'
import { Box, Star } from 'lucide-vue-next'
import type { RankHotRow } from '../../../../../shared/dto/analytics'
import RankChange from '../components/RankChange.vue'
import { rankMove } from './rank-format'

type T = (key: string, params?: Record<string, unknown>) => string

/** 两行单元格：主值与灰色说明。 */
export const twoLine = (main: VNodeChild, sub: string): VNodeChild =>
  h('div', { class: 'cell' }, [
    h('div', { class: 'cell__main' }, [main]),
    h('div', { class: 'cell__sub' }, sub)
  ])

export const rankBadge = (rank: number, top: boolean): VNodeChild =>
  h('b', { class: ['rank-no', { 'is-top': top }] }, String(rank))

/** 热门排名：上一期名次大于 0 时显示升降与差值，否则显示当前名次。 */
export function hotRank(rank: number, lastRank: number): VNodeChild {
  const move = rankMove(rank, lastRank)
  return lastRank > 0 ? h(RankChange, { trend: move.trend, n: move.n }) : String(rank)
}

function tags(r: RankHotRow, t: T): VNodeChild[] {
  const list: string[] = []
  if (r.lastRank < 0) list.push(t('analytics.rank.tags.newEntry'))
  if (r.remarks >= 10_000) list.push(t('analytics.rank.tags.tenThousand'))
  else if (r.remarks >= 1_000) list.push(t('analytics.rank.tags.thousand'))
  if (r.onRankDays > 0) list.push(t('analytics.rank.tags.onRank', { n: r.onRankDays }))
  return list.map((text) => h(NTag, { size: 'tiny', bordered: false, type: 'warning' }, () => text))
}

/** 模组列：图标、名称、开发者、标签与分类。 */
export function moduleCell(r: RankHotRow, ctx: { t: T; typeName: string }): VNodeChild {
  const icon = r.iconUrl ? h('img', { src: r.iconUrl, alt: '' }) : h(Box, { size: 22 })
  return h('div', { class: 'mod' }, [
    h('div', { class: 'mod__icon' }, [icon]),
    h('div', { class: 'mod__body' }, [
      h('div', { class: 'mod__name' }, r.name),
      h('div', { class: 'cell__sub' }, ctx.t('analytics.rank.developer', { name: r.developer })),
      h('div', { class: 'mod__tags' }, [
        ...tags(r, ctx.t),
        h('span', { class: 'mod__type' }, [h('i'), ctx.typeName])
      ])
    ])
  ])
}

export const ratingCell = (r: RankHotRow, t: T): VNodeChild =>
  twoLine(
    h('span', { class: 'rating' }, [
      h(Star, { size: 13 }),
      r.rating === null ? t('analytics.rank.none') : String(r.rating)
    ]),
    t('analytics.rank.remarks', { n: r.remarks })
  )
