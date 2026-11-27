import type { NemcClient } from '@workbench/nemc-api'
import { isOk, ok, type Result } from '@workbench/shared'
import type { ListingTabsView } from '../../../../shared/dto/listing'

/** 三级标签的显示条件；配置读取失败时按关闭处理。 */
export async function shellTabs(client: NemcClient): Promise<Result<ListingTabsView>> {
  // 只需要官方账号标记：取自 users/me（读缓存），不读取完整的个人信息
  const [setting, user] = await Promise.all([
    client.siteConfig.setting('collection_setting'),
    client.editor.user()
  ])
  const flag = isOk(setting) ? setting.value['resource_combine_pack_tab_show_switch'] : null
  return ok({
    combos: String(flag) === '1',
    persona: isOk(user) && user.value.official
  })
}
