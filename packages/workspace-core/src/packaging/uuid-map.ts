/** 推送用的 UUID 改写表：项目各包的 header 与模块 UUID，已有的沿用，新出现的随机生成。 */
import { randomUUID } from 'node:crypto'
import { WORKBENCH_LIMITS } from '../config/workbench-limits'
import type { Manifest } from '../manifest/manifest'

const uuidsIn = (manifest: Manifest): string[] => [
  manifest.header.uuid,
  ...manifest.modules.map((m) => m.uuid)
]

/** 返回新的完整改写表与是否新增了条目。 */
export function planUuidMap(
  manifests: readonly Manifest[],
  existing: Readonly<Record<string, string>>
): { map: Record<string, string>; added: boolean } {
  const map: Record<string, string> = { ...existing }
  let added = false
  const used = new Set(Object.values(map))
  for (const manifest of manifests) {
    for (const uuid of uuidsIn(manifest)) {
      if (!uuid || map[uuid]) continue
      let next = randomUUID()
      while (used.has(next)) next = randomUUID()
      used.add(next)
      map[uuid] = next
      added = true
    }
  }
  return { map, added }
}

/** 源码中全部的 UUID（各包的 header 与模块），去重后排序；推送 UUID 设置的快照与它比较。 */
export function sourceUuidsOf(manifests: readonly Manifest[]): string[] {
  const all = new Set(manifests.flatMap(uuidsIn).filter(Boolean))
  return [...all].sort().slice(0, WORKBENCH_LIMITS.uuids)
}

/** 两份排好序的 UUID 列表是否相同。 */
export const sameUuids = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((uuid, i) => uuid === b[i])
