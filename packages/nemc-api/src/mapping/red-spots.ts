import { asRecord, readNumber } from './read'

/** 信用分红点解析结果：配置版本与已读版本均存在且不等时为未读。 */
export interface ParsedCreditNotice {
  readonly unread: boolean
  /** 清除红点时回传的配置版本；支持纯数字与非纯数字版本串。 */
  readonly version: number | string
}

function readVersionToken(
  value: unknown
): { raw: number | string; text: string; num: number } | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return { raw: value, text: String(value), num: value }
  }
  if (typeof value === 'string') {
    const text = value.trim()
    if (!text) return null
    const num = readNumber(text, Number.NaN)
    return { raw: Number.isNaN(num) ? text : num, text, num }
  }
  return null
}

/**
 * 统一解析 others/red-spots 中的信用分版本比对逻辑，供首页红点与开发者中心共用，
 * 避免两处分别按字符串/数字解析导致“首页亮红点但详情页跳过清除”的死锁。
 */
export function parseCreditNotice(data: unknown): ParsedCreditNotice {
  const spots = asRecord(data)
  const version = readVersionToken(spots['CREDIT_POINT_CONFIG_VERSION'])
  const viewed = readVersionToken(spots['CREDIT_POINT_PAGE_VIEW'])
  if (!version) return { unread: false, version: 0 }
  if (!viewed) return { unread: false, version: version.raw }
  const bothNumeric = !Number.isNaN(version.num) && !Number.isNaN(viewed.num)
  const unread = bothNumeric ? version.num !== viewed.num : version.text !== viewed.text
  return { unread, version: version.raw }
}
