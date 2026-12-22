import { pass, reject, type DemoRoute } from '../../demo/demo-router'
import {
  getCategory,
  postFlashSaleApply,
  postFlashSaleHistory,
  postFlashSaleNum
} from '../../endpoints/endpoints.gen'
import { asRecord, readNumber, readString } from '../../mapping/read'

/** 演示作品：覆盖可报名、价格不足、非钻石、未上架几种情况。 */
const ITEMS: Readonly<Record<string, Record<string, unknown>>> = {
  '4630001': { item_name: '星露农场', price: 300, price_type: 'diamond', item_real_status: 1 },
  '4630002': { item_name: '方块厨房', price: 60, price_type: 'diamond', item_real_status: 1 },
  '4630003': { item_name: '远古遗迹', price: 200, price_type: 'emerald', item_real_status: 1 },
  '4630004': { item_name: '浮空岛屿', price: 500, price_type: 'diamond', item_real_status: 0 }
}

// 名额按日期确定性地生成，便于演示满额与关闭的日期
const seededUsage = (date: string): number => {
  const n = Number(date.slice(-2))
  if (n % 11 === 0) return -1
  return n % 7 === 0 ? 15 : n % 9
}

export function flashSaleDemoRoutes(): DemoRoute[] {
  const usage = new Map<string, number>()
  const history: Record<string, unknown>[] = [
    { date: '20261108', item_id: '4630001', item_name: '星露农场', status: 1 },
    { date: '20261031', item_id: '4630001', item_name: '星露农场', status: 2 }
  ]
  const used = (date: string): number => usage.get(date) ?? seededUsage(date)

  return [
    {
      method: 'POST',
      path: postFlashSaleNum.path(),
      handle: ({ body }) => {
        const dates = readString(asRecord(body)['date']).split(',').filter(Boolean)
        return { daily_quota: 15, res_info: Object.fromEntries(dates.map((d) => [d, used(d)])) }
      }
    },
    {
      method: 'GET',
      path: getCategory.path('pe', ':id'),
      handle: ({ params }) => {
        const id = params['id'] ?? ''
        const item = ITEMS[id]
        // 非秒杀演示作品交由下游领域（例如整合包核心模组查询）继续匹配
        return item ? { item_id: id, ...item, channel: [] } : pass()
      }
    },
    {
      method: 'POST',
      path: postFlashSaleApply.path(),
      handle: ({ body }) => {
        const b = asRecord(body)
        const id = readString(b['item_id'])
        const date = readString(b['date'])
        if (history.some((h) => h['item_id'] === id && h['date'] === date)) {
          return reject('repeat', '该作品在这一天已经报名')
        }
        if (readNumber(b['flashsale_num']) % 1000 !== 0)
          return reject('params error', '秒杀数量不合法')
        usage.set(date, used(date) + 1)
        history.unshift({ date, item_id: id, item_name: ITEMS[id]?.['item_name'] ?? '', status: 0 })
        return {}
      }
    },
    { method: 'POST', path: postFlashSaleHistory.path(), handle: () => ({ res_info: history }) }
  ]
}
