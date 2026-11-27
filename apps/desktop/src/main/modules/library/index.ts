/** library 模块：资源库的位置、目录结构与清单（docs/architecture/local-storage.md §6）；存储根目录与测试数据的占用由 storage 模块负责。 */
import { mapOk, ok, type Result } from '@workbench/shared'
import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../ipc/router'
import { createLibraryService, type LibraryDeps, type LibraryService } from './library.service'

export type { LibraryDeps } from './library.service'

function libraryRoutes(service: LibraryService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'library:status',
      schema: z.null(),
      handle: async () => ok(await service.status())
    }),
    defineRoute({ channel: 'library:confirm', schema: z.null(), handle: () => service.confirm() }),
    defineRoute({ channel: 'library:choose', schema: z.null(), handle: () => service.choose() }),
    defineRoute({ channel: 'library:open-folder', schema: z.null(), handle: () => service.open() })
  ]
}

export function createLibraryModule(deps: LibraryDeps) {
  const service = createLibraryService(deps)
  /** 资源库根目录；还没有设置时失败。 */
  const root = async (): Promise<Result<string>> => mapOk(await service.paths(), (p) => p.root)
  return { service, root, routes: libraryRoutes(service) }
}
