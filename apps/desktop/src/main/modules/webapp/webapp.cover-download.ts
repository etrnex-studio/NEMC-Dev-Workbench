/** 平台组件的图标（图片槽位 5），用作本地项目的封面。 */
import { fail, isOk, type Result } from '@workbench/shared'
import type { WebappDeps } from './webapp.context'

const ICON_SLOT = 5

export function createCoverDownloader(deps: Pick<WebappDeps, 'gate' | 'fetchImage'>) {
  return async function coverImage(componentId: string): Promise<Result<Uint8Array>> {
    // 演示数据的图标是界面生成的矢量图，不是平台上的图片文件
    if ((await deps.gate.demo()) === true) {
      return fail('invalid', '演示账号的组件图标不能下载为封面', { code: 'demo_cover' })
    }
    const detail = await deps.gate.read((client) => client.listing.detail(componentId))
    if (!isOk(detail)) return detail
    const icon = detail.value.images.find((image) => image.slotId === ICON_SLOT)?.url ?? ''
    if (!icon) return fail('invalid', '这个组件还没有图标', { code: 'no_icon' })
    return deps.fetchImage(icon)
  }
}
