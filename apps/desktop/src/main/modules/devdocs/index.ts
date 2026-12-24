/**
 * devdocs 模块：读取官网公开的开发文档（开发指南、API 文档、教学课程），提供目录、Markdown 正文与全文搜索。
 * 不负责：开发者平台的任何请求（公开请求由组合根注入，不带账号与 Cookie）。
 */
import type { JsonStore } from '../../infra/json-store'
import type { Logger } from '../../infra/logger'
import type { PublicFetch } from '../../infra/public-fetch'
import { createDocsCache } from './devdocs.cache'
import { createDocFavorites, type FavoritesFile } from './devdocs.favorites'
import { devDocsRoutes } from './devdocs.ipc'
import { NEWDEV_ASSETS_PREFIX, NEWDEV_DOCS_ROOT } from './devdocs.newdev-site'
import { SEARCH_API } from './devdocs.search'
import { createDevDocsService } from './devdocs.service'
import { DOCS_ROOT } from './devdocs.site'

export { emptyFavorites, favoritesFileSchema } from './devdocs.favorites'

/** 公开请求只放行的地址前缀：旧版文档站、新版文档站（及其 CDN 静态资源）与搜索接口。 */
export const DEVDOCS_FETCH_PREFIXES = [
  `${DOCS_ROOT}/`,
  `${NEWDEV_DOCS_ROOT}/`,
  NEWDEV_ASSETS_PREFIX,
  `${SEARCH_API}?`
] as const

export function createDevDocsModule(deps: {
  fetch: PublicFetch
  cacheDir: string
  favorites: JsonStore<FavoritesFile>
  logger: Logger
}) {
  const service = createDevDocsService({
    fetch: deps.fetch,
    cache: createDocsCache(deps.cacheDir),
    logger: deps.logger,
    favorites: createDocFavorites(deps.favorites)
  })
  return { routes: devDocsRoutes(service), dispose: () => service.dispose?.() }
}
