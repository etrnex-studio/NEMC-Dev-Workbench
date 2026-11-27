import { join } from 'node:path'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { JsonStore } from '../../infra/json-store'
import type { ProjectsDeps } from './projects.ports'
import type { ProjectEntry, ProjectIndexFile } from './projects.schema'

export interface LibraryDirs {
  readonly root: string
  readonly projects: string
  readonly index: string
  readonly tmp: string
}

/** 当前资源库与它的项目索引；资源库换位置后自动换成新位置的索引。 */
export interface IndexAccess {
  readonly dirs: LibraryDirs
  read(): Promise<ProjectIndexFile>
  update(change: (file: ProjectIndexFile) => ProjectIndexFile): Promise<ProjectIndexFile>
}

export function createIndexAccess(deps: ProjectsDeps): () => Promise<Result<IndexAccess>> {
  const stores = new Map<string, JsonStore<ProjectIndexFile>>()
  // 同一资源库的写入排队进行，避免并发导入时互相覆盖
  let queue: Promise<unknown> = Promise.resolve()

  return async () => {
    const paths = await deps.library.paths()
    if (!isOk(paths)) return paths
    const file = join(paths.value.index, 'projects.json')
    let store = stores.get(file)
    if (!store) {
      store = deps.openIndex(file)
      stores.set(file, store)
    }
    const current = store
    return ok({
      dirs: paths.value,
      read: () => current.read(),
      update(change) {
        const next = queue.then(async () => {
          const updated = change(await current.read())
          await current.write(updated)
          return updated
        })
        queue = next.catch(() => undefined)
        return next
      }
    })
  }
}

/** 项目目录：资源库内的项目只记目录名，资源库搬动后仍然有效。 */
export const entryPath = (entry: ProjectEntry, dirs: LibraryDirs): string =>
  entry.location.kind === 'library' ? join(dirs.projects, entry.location.dir) : entry.location.path

export function findEntry(file: ProjectIndexFile, id: string): Result<ProjectEntry> {
  const entry = file.projects.find((p) => p.id === id)
  return entry ? ok(entry) : fail('invalid', '找不到这个项目', { code: 'project_unknown' })
}

/** 路径比较：Windows 不区分大小写。 */
export const samePath = (a: string, b: string): boolean =>
  process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
