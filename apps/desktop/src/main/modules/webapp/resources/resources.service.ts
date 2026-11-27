import type { NemcClient } from '@workbench/nemc-api'
import { mapOk, type Result } from '@workbench/shared'
import type { ResourcesContextView } from '../../../../shared/dto/resources'
import { htmlToText } from '../../../infra/html-text'

/** 其他资源页的上下文：开关、价格配置与 mc_consts；平台文案转成纯文本。 */
export async function loadContext(client: NemcClient): Promise<Result<ResourcesContextView>> {
  return mapOk(await client.resources.context(), ({ settings: s, user, consts }) => ({
    selfTestEnabled: s.selfTestEnabled,
    comboMinPrice: s.comboMinPrice,
    newPriceRankSwitch: s.newPriceRankSwitch,
    queueTooLong: htmlToText(s.queueTooLongHtml),
    emeraldClosed: s.emeraldClosed,
    user,
    consts
  }))
}
