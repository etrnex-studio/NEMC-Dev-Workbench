import { useSessionStore } from '../../../stores/session.store'

/** 记住上次的选择：按账号隔离，只保存资源 ID 与指标等选项，不保存业务数据。 */
export function usePrefs<T extends object>(scope: string) {
  const session = useSessionStore()
  const key = (): string => `nw.analytics.${session.view?.activeId ?? 'none'}.${scope}`

  function load(): Partial<T> {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(key()) ?? '{}')
      return typeof parsed === 'object' && parsed !== null ? (parsed as Partial<T>) : {}
    } catch {
      // 内容损坏时按没有记录处理
      return {}
    }
  }

  function save(value: T): void {
    try {
      localStorage.setItem(key(), JSON.stringify(value))
    } catch {
      // 存储不可用时只是不记忆选择
    }
  }

  return { load, save }
}

/** 记录里的资源 ID 列表；格式不对时为空。 */
export const storedIds = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string').slice(0, 10) : []
