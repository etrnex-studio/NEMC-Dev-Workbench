import { byPath, type PackageEntry, type PackageTree } from '../tree'

/** 按 { 包内路径: 内容 } 生成内存中的包；以 / 结尾的键为空目录，上级目录自动补上。 */
export function memoryTree(files: Readonly<Record<string, string | Uint8Array>>): PackageTree {
  const data = new Map<string, Uint8Array>()
  const dirs = new Set<string>()
  const addParents = (path: string): void => {
    const parts = path.split('/')
    for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'))
  }
  for (const [key, value] of Object.entries(files)) {
    if (key.endsWith('/')) {
      const dir = key.slice(0, -1)
      dirs.add(dir)
      addParents(dir)
      continue
    }
    addParents(key)
    data.set(key, typeof value === 'string' ? new TextEncoder().encode(value) : value)
  }
  const entries: PackageEntry[] = [
    ...[...dirs].map((path) => ({ path, dir: true, size: 0 })),
    ...[...data].map(([path, bytes]) => ({ path, dir: false, size: bytes.length }))
  ].sort(byPath)
  return {
    entries,
    read: async (path, maxBytes) => data.get(path)?.subarray(0, maxBytes) ?? null
  }
}

/** 最小的 manifest.json 文本。 */
export function manifest(
  type: 'data' | 'resources' | 'script',
  options: { uuid?: string; minEngine?: number[] | null; version?: number[] } = {}
): string {
  const header: Record<string, unknown> = {
    name: 'pack',
    uuid: options.uuid ?? '00000000-0000-4000-8000-000000000001',
    version: options.version ?? [1, 0, 0]
  }
  if (options.minEngine !== null) header['min_engine_version'] = options.minEngine ?? [1, 18, 0]
  return JSON.stringify({
    format_version: 2,
    header,
    modules: [{ type, uuid: '00000000-0000-4000-8000-0000000000ff', version: [1, 0, 0] }]
  })
}
