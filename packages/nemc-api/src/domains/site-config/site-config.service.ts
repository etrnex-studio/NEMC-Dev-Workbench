import { isOk, ok, type Result, mapOk } from '@workbench/shared'
import { getCommonConfig, getMcConstants, getTutorial } from '../../endpoints/endpoints.gen'
import { asArray, asRecord, readNumber, readString } from '../../mapping/read'
import type { Transport } from '../../transport/transport'

/** 平台运营配置；setting 的结构随配置名而不同，由使用方各自读取。 */
export interface SiteConfigService {
  setting(name: string): Promise<Result<Readonly<Record<string, unknown>>>>
  /** 推广与活动的规则说明页地址。 */
  tutorialUrl(): Promise<Result<string>>
  /** 手机版资源类型码与名称（mc_consts 的 pri_type.pe）。 */
  peItemTypes(): Promise<Result<Readonly<Record<number, string>>>>
}

export function createSiteConfigService(transport: Transport): SiteConfigService {
  const get = (path: string) => transport.request({ method: 'GET', path })
  return {
    setting: async (name) => {
      const result = await get(getCommonConfig.path(name))
      return mapOk(result, (v) => asRecord(asRecord(v)['setting']))
    },
    tutorialUrl: async () => {
      const result = await get(getTutorial.path())
      return mapOk(result, (v) => readString(asRecord(v)['url']))
    },
    peItemTypes: async () => {
      const result = await get(getMcConstants.path())
      if (!isOk(result)) return result
      const types = asArray(asRecord(asRecord(result.value)['pri_type'])['pe']).map(asRecord)
      return ok(Object.fromEntries(types.map((t) => [readNumber(t['id']), readString(t['title'])])))
    }
  }
}
