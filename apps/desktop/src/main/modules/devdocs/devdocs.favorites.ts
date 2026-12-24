import { z } from 'zod'
import {
  DOCS_ALL_SECTIONS,
  type DocFavorite,
  type DocPageEntry,
  type DocsSection
} from '../../../shared/dto/devdocs'
import type { JsonStore } from '../../infra/json-store'

// 收藏数量有上限，超过时去掉最早收藏的
const MAX_FAVORITES = 50

export const favoritesFileSchema = z
  .object({
    version: z.literal(1),
    items: z
      .array(
        z
          .object({
            section: z.enum(DOCS_ALL_SECTIONS),
            path: z.string().startsWith('/').max(1000),
            title: z.string().max(200),
            addedAt: z.number().int()
          })
          .strict()
      )
      .max(200)
  })
  .strict()

export type FavoritesFile = z.infer<typeof favoritesFileSchema>

export const emptyFavorites = (): FavoritesFile => ({ version: 1, items: [] })

export interface DocFavorites {
  list(): Promise<DocFavorite[]>
  set(
    entry: { section: DocsSection; path: string; title: string },
    on: boolean
  ): Promise<DocFavorite[]>
  /** 读到某部分的最新目录后，去掉已不存在的页面，并更新标题。 */
  prune(section: DocsSection, pages: readonly DocPageEntry[]): Promise<void>
}

export function createDocFavorites(store: JsonStore<FavoritesFile>, now = Date.now): DocFavorites {
  const save = async (items: DocFavorite[]) => {
    await store.write({ version: 1, items })
    return items
  }
  return {
    list: async () => (await store.read()).items,
    async set(entry, on) {
      const rest = (await store.read()).items.filter(
        (f) => !(f.section === entry.section && f.path === entry.path)
      )
      if (!on) return save(rest)
      return save([{ ...entry, addedAt: now() }, ...rest].slice(0, MAX_FAVORITES))
    },
    async prune(section, pages) {
      const { items } = await store.read()
      const titles = new Map(pages.map((p) => [p.path, p.title]))
      const next = items.flatMap((f) => {
        if (f.section !== section) return [f]
        const title = titles.get(f.path)
        return title === undefined ? [] : [{ ...f, title }]
      })
      if (JSON.stringify(next) !== JSON.stringify(items)) await save(next)
    }
  }
}
