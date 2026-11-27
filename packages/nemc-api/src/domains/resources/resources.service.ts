import { isOk, ok, type Result } from '@workbench/shared'
import { getCommonConfig, getMcConstants, getUserInfo } from '../../endpoints/endpoints.gen'
import { asRecord, type Raw } from '../../mapping/read'
import type { Transport } from '../../transport/transport'
import type { ResourcesContext } from './common.types'
import { createComboService, type ComboService } from './combo/combo.service'
import {
  SETTING_NAMES,
  toResourcesConsts,
  toResourcesSettings,
  toResourcesUser
} from './context.mapper'
import { createLobbyService, type LobbyService } from './lobby/lobby.service'
import { createPersonaService, type PersonaService } from './persona/persona.service'

/** 手机版其他资源：整合包、联机大厅商品、个性化皮肤。 */
export interface ResourcesService {
  /** 三个页面共用的运营配置、常量与账号字段。 */
  context(): Promise<Result<ResourcesContext>>
  readonly combo: ComboService
  readonly lobby: LobbyService
  readonly persona: PersonaService
}

async function readContext(transport: Transport): Promise<Result<ResourcesContext>> {
  const get = (path: string) => transport.request({ method: 'GET', path })
  const [me, consts, ...settings] = await Promise.all([
    get(getUserInfo.path()),
    get(getMcConstants.path()),
    ...SETTING_NAMES.map((name) => get(getCommonConfig.path(name)))
  ])
  if (!isOk(me)) return me
  if (!isOk(consts)) return consts
  // 配置缺失或读取失败时按空处理，与网页端取不到配置时的表现一致
  const byName = Object.fromEntries(
    SETTING_NAMES.map((name, i) => {
      const result = settings[i]
      const setting: Raw = result && isOk(result) ? asRecord(asRecord(result.value)['setting']) : {}
      return [name, setting]
    })
  ) as Record<(typeof SETTING_NAMES)[number], Raw>
  return ok({
    settings: toResourcesSettings(byName),
    user: toResourcesUser(me.value),
    consts: toResourcesConsts(consts.value)
  })
}

export function createResourcesService(transport: Transport): ResourcesService {
  return {
    context: () => readContext(transport),
    combo: createComboService(transport),
    lobby: createLobbyService(transport),
    persona: createPersonaService(transport)
  }
}
