/** 开发文档的 IPC 契约：读取官网公开文档，不涉及开发者平台与账号。 */
import type {
  DocCatalogView,
  DocFavorite,
  DocPageView,
  DocsSection,
  DocTextSearchView
} from '../../dto/devdocs'

export interface DevDocsContract {
  'devdocs:catalog': { request: { section: DocsSection }; response: DocCatalogView }
  'devdocs:page': { request: { section: DocsSection; path: string }; response: DocPageView }
  /** 全文搜索：经官网的搜索接口，section 为空时三部分都搜。 */
  'devdocs:search': {
    request: { keyword: string; section: DocsSection | null }
    response: DocTextSearchView
  }
  'devdocs:favorites': { request: null; response: DocFavorite[] }
  /** 收藏或取消收藏一页，返回新的收藏列表。 */
  'devdocs:favorite': {
    request: { section: DocsSection; path: string; on: boolean }
    response: DocFavorite[]
  }
}

export const DEVDOCS_CHANNELS = [
  'devdocs:catalog',
  'devdocs:page',
  'devdocs:search',
  'devdocs:favorites',
  'devdocs:favorite'
] as const satisfies readonly (keyof DevDocsContract)[]
