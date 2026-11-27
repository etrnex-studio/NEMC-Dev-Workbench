/** 开发文档用到的 IPC：目录、正文、全文搜索、收藏；外链交给系统浏览器。 */
import type { DocsSection } from '../../../../shared/dto/devdocs'
import { invoke } from '../../ipc/invoke'

export const devdocsApi = {
  catalog: (section: DocsSection) => invoke('devdocs:catalog', { section }),
  page: (section: DocsSection, path: string) => invoke('devdocs:page', { section, path }),
  search: (keyword: string, section: DocsSection | null) =>
    invoke('devdocs:search', { keyword, section }),
  favorites: () => invoke('devdocs:favorites', null),
  favorite: (section: DocsSection, path: string, on: boolean) =>
    invoke('devdocs:favorite', { section, path, on }),
  openExternal: (url: string) => invoke('app:open-external', { url })
}
