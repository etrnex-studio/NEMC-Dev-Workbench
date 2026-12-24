import { z } from 'zod'
import { DOCS_ALL_SECTIONS } from '../../../shared/dto/devdocs'
import { defineRoute, type AnyRoute } from '../../ipc/router'
import type { DevDocsService } from './devdocs.service'

const section = z.enum(DOCS_ALL_SECTIONS)
const path = z.string().startsWith('/').max(1000)
const keyword = z.string().trim().min(1).max(64)

export function devDocsRoutes(service: DevDocsService): AnyRoute[] {
  return [
    defineRoute({
      channel: 'devdocs:catalog',
      schema: z.object({ section }).strict(),
      handle: ({ section: s }) => service.catalog(s)
    }),
    defineRoute({
      channel: 'devdocs:page',
      schema: z.object({ section, path }).strict(),
      handle: ({ section: s, path: p }) => service.page(s, p)
    }),
    defineRoute({
      channel: 'devdocs:search',
      schema: z.object({ keyword, section: section.nullable() }).strict(),
      handle: ({ keyword: k, section: s }) => service.search(k, s)
    }),
    defineRoute({
      channel: 'devdocs:favorites',
      schema: z.null(),
      handle: () => service.favorites()
    }),
    defineRoute({
      channel: 'devdocs:favorite',
      schema: z.object({ section, path, on: z.boolean() }).strict(),
      handle: ({ section: s, path: p, on }) => service.favorite(s, p, on)
    })
  ]
}
