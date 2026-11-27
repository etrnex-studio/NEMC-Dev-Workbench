import type { DemoRoute } from '../../demo/demo-router'
import { comboDemoRoutes } from './combo/combo.demo'
import { lobbyDemoRoutes } from './lobby/lobby.demo'
import { personaDemoRoutes } from './persona/persona.demo'

/** 手机版其他资源：整合包、联机大厅商品、个性化皮肤的演示数据。 */
export function resourcesDemoRoutes(): DemoRoute[] {
  return [...comboDemoRoutes(), ...lobbyDemoRoutes(), ...personaDemoRoutes()]
}
