/** 渲染进程浏览器存储封装：统一兜底隐私模式/存储满/无效 JSON，减少重复 try/catch。 */
type StorageArea = 'local' | 'session'

export interface StorageOptions {
  readonly area?: StorageArea
  readonly storage?: Storage
}

function resolveArea(options?: StorageOptions): Storage | null {
  if (options?.storage) return options.storage
  const area = options?.area ?? 'local'
  try {
    if (area === 'local') return typeof localStorage === 'undefined' ? null : localStorage
    return typeof sessionStorage === 'undefined' ? null : sessionStorage
  } catch {
    return null
  }
}

export function readStorageText(key: string, options?: StorageOptions): string | null {
  const storage = resolveArea(options)
  if (!storage) return null
  try {
    return storage.getItem(key)
  } catch {
    return null
  }
}

export function writeStorageText(
  key: string,
  value: string | null,
  options?: StorageOptions
): void {
  const storage = resolveArea(options)
  if (!storage) return
  try {
    if (value === null) storage.removeItem(key)
    else storage.setItem(key, value)
  } catch {
    // 存储不可用或配额已满时仅保留内存状态
  }
}

export function readStorageJson<T>(key: string, options?: StorageOptions): T | null {
  const raw = readStorageText(key, options)
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export function writeStorageJson(key: string, value: unknown, options?: StorageOptions): void {
  writeStorageText(key, JSON.stringify(value), options)
}
