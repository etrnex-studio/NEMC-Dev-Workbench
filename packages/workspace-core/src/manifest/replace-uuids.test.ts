import { describe, expect, it } from 'vitest'
import { replaceUuids } from './replace-uuids'

const OLD = 'aaaaaaaa-1111-2222-3333-444444444444'
const NEW = '99999999-8888-7777-6666-555555555555'

describe('replaceUuids', () => {
  it('不区分大小写地替换，注释、格式与键序保持不变', () => {
    const text = `{
  // 依赖 ${OLD}
  "uuid": "${OLD.toUpperCase()}",
  "z": 1, "a": 2
}`
    expect(replaceUuids(text, { [OLD]: NEW })).toBe(`{
  // 依赖 ${NEW}
  "uuid": "${NEW}",
  "z": 1, "a": 2
}`)
  })

  it('map 的键也不区分大小写', () => {
    expect(replaceUuids(`"${OLD}"`, { [OLD.toUpperCase()]: NEW })).toBe(`"${NEW}"`)
  })

  it('只替换完整的 UUID，不替换更长字符串中的片段', () => {
    const text = `"x${OLD}" "${OLD}0" "${OLD}-1" "${OLD}"`
    expect(replaceUuids(text, { [OLD]: NEW })).toBe(`"x${OLD}" "${OLD}0" "${OLD}-1" "${NEW}"`)
  })

  it('不在 map 中的 UUID 原样保留', () => {
    const other = 'bbbbbbbb-1111-2222-3333-444444444444'
    expect(replaceUuids(`${other} ${OLD}`, { [OLD]: NEW })).toBe(`${other} ${NEW}`)
    expect(replaceUuids(OLD, {})).toBe(OLD)
  })
})
