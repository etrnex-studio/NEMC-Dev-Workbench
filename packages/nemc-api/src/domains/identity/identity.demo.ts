import type { DemoRoute } from '../../demo/demo-router'
import { getUserAuthInfo, getUserInfo } from '../../endpoints/endpoints.gen'

/** 演示账号：虚构数据，字段形状与平台一致；不放任何人身信息字段。 */
const DEMO_USER = {
  user_id: 'demo-0001',
  nickname: '演示开发者',
  is_oversea: false,
  is_sub_developer: false,
  role: 1,
  bind_player: { nickname: '演示玩家' },
  official_authority: '',
  // 演示账号按官方账号处理，以便展示只对官方账号开放的页面
  official: true,
  level: 'Lv3',
  exp: 2680,
  onsale_item_count: 12,
  up_max: 20,
  income: 18_650.5,
  unextract_income: 3_420
} as const

/** 演示头像：像素风的 SVG，避免引用任何真实素材。 */
const DEMO_AVATAR = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" shape-rendering="crispEdges">' +
    '<rect width="8" height="8" fill="#34507e"/><rect y="5" width="8" height="3" fill="#2f4972"/>' +
    '<rect x="2" y="2" width="1" height="1" fill="#e6eaf0"/><rect x="5" y="2" width="1" height="1" fill="#e6eaf0"/>' +
    '<rect x="3" y="4" width="2" height="1" fill="#e6eaf0"/></svg>'
)}`

/** extra 让其他领域的演示数据合并进 users/me，例如推广位保证金。 */
export function identityDemoRoutes(extra: () => Record<string, unknown> = () => ({})): DemoRoute[] {
  return [
    { method: 'GET', path: getUserInfo.path(), handle: () => ({ ...DEMO_USER, ...extra() }) },
    {
      method: 'GET',
      path: getUserAuthInfo.path(),
      handle: () => ({
        head_img: DEMO_AVATAR,
        status: 'accept',
        content: '<p>这是一个演示账号，专注于生存玩法与原创地图。</p>'
      })
    }
  ]
}
