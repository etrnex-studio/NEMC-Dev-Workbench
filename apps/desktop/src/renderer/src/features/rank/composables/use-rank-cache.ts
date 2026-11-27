import type { Result } from '@workbench/shared'
import { useRequest } from '../../../composables/use-request'

export type RankCache = <T>(key: string, call: () => Promise<Result<T>>) => Promise<T | undefined>

/** 同一次进入榜单页内，同一榜单与分类只请求一次（网页端以 type-itemType 为键缓存）；失败不缓存。 */
export function useRankCache(): RankCache {
  const { run } = useRequest()
  const store = new Map<string, Promise<unknown>>()
  return <T>(key: string, call: () => Promise<Result<T>>): Promise<T | undefined> => {
    const hit = store.get(key) as Promise<T | undefined> | undefined
    if (hit) return hit
    const pending = run(call).then((value) => {
      if (value === undefined) store.delete(key)
      return value
    })
    store.set(key, pending)
    return pending
  }
}
