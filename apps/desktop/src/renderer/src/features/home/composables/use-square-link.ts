import { useRouter, type RouteLocationRaw } from 'vue-router'
import type { SquareTarget } from '../../../../../shared/dto/community'
import { homeApi } from '../home-api'

/** 网页端站内路径（# 之后）到工作台页面的对应；没有对应时打开开发者平台网页。 */
const INTERNAL: readonly [RegExp, RouteLocationRaw][] = [
  [/^\/?(data|analysis)/i, { name: 'analytics' }],
  [/^\/?income/i, { name: 'income' }],
  [/^\/?(rank|depWorkList)/i, { name: 'rank' }],
  [/^\/?(feedback|comment|refund)/i, { name: 'feedback' }],
  [/^\/?(work|pe)/i, { name: 'listing' }],
  [
    /^\/?(activity|module_activity|module_list)/i,
    { name: 'platformFeatures', query: { tab: 'moduleActivity' } }
  ],
  [/^\/?(auction|pe_auction)/i, { name: 'platformFeatures', query: { tab: 'pcPromotion' } }],
  [/^\/?flash_sale/i, { name: 'platformFeatures', query: { tab: 'flashSale' } }],
  [/^\/?batch_gift/i, { name: 'platformFeatures', query: { tab: 'batchGift' } }]
]
const WEB_CONSOLE = 'https://mc.163.com/dev/'

/** 广场里的链接：外链用系统浏览器，作品活动与站内路径换成工作台页面。 */
export function useSquareLink() {
  const router = useRouter()
  return function open(target: SquareTarget): void {
    if (target.kind === 'external') void homeApi.openExternal(target.url)
    else if (target.kind === 'activity') {
      void router.push({ name: 'platformFeatures', query: { tab: 'moduleActivity' } })
    } else if (target.kind === 'internal') {
      const hit = INTERNAL.find(([pattern]) => pattern.test(target.path))
      if (hit) void router.push(hit[1])
      else void homeApi.openExternal(WEB_CONSOLE)
    }
  }
}
