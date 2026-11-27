import { randomBytes } from 'node:crypto'

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const MAX_TIME = 2 ** 48 - 1

function encode(value: bigint, length: number): string {
  let out = ''
  let rest = value
  for (let i = 0; i < length; i += 1) {
    out = CROCKFORD.charAt(Number(rest & 31n)) + out
    rest >>= 5n
  }
  return out
}

/** 项目 ID 的格式：26 位 Crockford Base32（大写）。 */
export const PROJECT_ID = /^[0-9A-HJKMNP-TV-Z]{26}$/

/** 生成项目 ID（ULID）：48 位毫秒时间加 80 位随机数，按生成时间排序。 */
export function newProjectId(now: number = Date.now()): string {
  const time = BigInt(Math.min(Math.max(Math.floor(now), 0), MAX_TIME))
  const random = BigInt(`0x${randomBytes(10).toString('hex')}`)
  return encode(time, 10) + encode(random, 16)
}
