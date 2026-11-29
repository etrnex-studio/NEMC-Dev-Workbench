import { readStorageJson, writeStorageJson } from '../../../lib/web-storage'
import { useSessionStore } from '../../../stores/session.store'

/** 记住上次的选择：按账号隔离，只保存资源 ID 与指标等选项，不保存业务数据。 */
export function usePrefs<T extends object>(scope: string) {
  const session = useSessionStore()
  const key = (): string => `nw.analytics.${session.view?.activeId ?? 'none'}.${scope}`

  function load(): Partial<T> {
    const parsed = readStorageJson<unknown>(key())
    return typeof parsed === 'object' && parsed !== null ? (parsed as Partial<T>) : {}
  }

  const save = (value: T): void => writeStorageJson(key(), value)

  return { load, save }
}

/** 记录里的资源 ID 列表；格式不对时为空。 */
export const storedIds = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string').slice(0, 10) : []
