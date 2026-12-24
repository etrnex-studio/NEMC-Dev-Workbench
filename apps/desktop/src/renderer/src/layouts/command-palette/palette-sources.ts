/** 命令面板的动态数据源构造器：本地项目、已登录平台组件与官方开发文档。 */
import type { Router } from 'vue-router'
import {
  BookOpen,
  Box,
  ChartColumn,
  Code2,
  FolderKanban,
  FolderOpen,
  Globe,
  Pencil,
  Play,
  ShieldCheck
} from 'lucide-vue-next'
import {
  DOCS_NEW_SECTIONS,
  type DocCatalogView,
  type DocsSection
} from '../../../../shared/dto/devdocs'
import type { ItemBrief, ListingRowView } from '../../../../shared/dto/listing'
import type { ProjectCard } from '../../../../shared/dto/projects'
import type { PaletteItem, PaletteSubAction } from './palette-types'

type Translate = (key: string) => string

export interface ProjectActionHandlers {
  readonly router: Router
  readonly openEditor: (id: string) => Promise<void>
  readonly openFolder: (id: string) => Promise<void>
}

function projectSubActions(
  project: ProjectCard,
  t: Translate,
  handlers: ProjectActionHandlers
): PaletteSubAction[] {
  const actions: PaletteSubAction[] = []
  if (project.health === 'ok') {
    actions.push(
      {
        id: 'editor',
        label: t('palette.projectActions.editor'),
        icon: Code2,
        run: () => handlers.openEditor(project.id)
      },
      {
        id: 'folder',
        label: t('palette.projectActions.folder'),
        icon: FolderOpen,
        run: () => handlers.openFolder(project.id)
      }
    )
  }
  actions.push(
    {
      id: 'testing',
      label: t('palette.projectActions.testing'),
      icon: Play,
      run: () =>
        void handlers.router.push({
          name: 'projectDetail',
          params: { id: project.id },
          query: { tab: 'testing' }
        })
    },
    {
      id: 'review',
      label: t('palette.projectActions.review'),
      icon: ShieldCheck,
      run: () =>
        void handlers.router.push({
          name: 'projectDetail',
          params: { id: project.id },
          query: { tab: 'review' }
        })
    },
    {
      id: 'platform',
      label: t('palette.projectActions.platform'),
      icon: Globe,
      run: () =>
        void handlers.router.push({
          name: 'projectDetail',
          params: { id: project.id },
          query: { tab: 'platform' }
        })
    }
  )
  return actions
}

export function buildProjectItems(
  projects: readonly ProjectCard[],
  t: Translate,
  handlers: ProjectActionHandlers
): PaletteItem[] {
  return projects.map((project) => ({
    id: `project:${project.id}`,
    group: 'projects',
    title: project.name,
    subtitle: project.description || project.path,
    badge: project.version ?? undefined,
    icon: FolderKanban,
    keywords: [
      project.id,
      project.type ?? '',
      ...project.tags,
      ...project.componentIds,
      project.git?.branch ?? ''
    ].filter(Boolean),
    actions: projectSubActions(project, t, handlers),
    recordRecent: true,
    run: () => void handlers.router.push({ name: 'projectDetail', params: { id: project.id } })
  }))
}

interface ComponentEntry {
  readonly id: string
  readonly name: string
  readonly typeName: string
  readonly status: string
}

function mergeComponents(
  briefs: ReadonlyMap<string, ItemBrief>,
  remote: readonly ListingRowView[]
): ComponentEntry[] {
  const seen = new Map<string, ComponentEntry>()
  for (const row of remote) {
    const cached = briefs.get(row.id)
    seen.set(row.id, {
      id: row.id,
      name: row.name,
      typeName: cached?.typeName ?? '',
      status: row.status
    })
  }
  for (const brief of briefs.values()) {
    if (!seen.has(brief.id)) {
      seen.set(brief.id, {
        id: brief.id,
        name: brief.name,
        typeName: brief.typeName,
        status: brief.status
      })
    }
  }
  return [...seen.values()]
}

export interface ComponentSourceInput {
  readonly briefs: ReadonlyMap<string, ItemBrief>
  readonly remote: readonly ListingRowView[]
}

export function buildComponentItems(
  source: ComponentSourceInput,
  t: Translate,
  router: Router
): PaletteItem[] {
  return mergeComponents(source.briefs, source.remote).map((item) => ({
    id: `component:${item.id}`,
    group: 'components',
    title: item.name,
    subtitle: item.typeName ? `${item.typeName} · ${item.id}` : item.id,
    icon: Box,
    keywords: [item.id, item.typeName, item.status].filter(Boolean),
    actions: [
      {
        id: 'edit',
        label: t('palette.componentActions.edit'),
        icon: Pencil,
        run: () => void router.push({ name: 'listingEdit', params: { id: item.id } })
      },
      {
        id: 'analytics',
        label: t('palette.componentActions.analytics'),
        icon: ChartColumn,
        run: () =>
          void router.push({
            name: 'analyticsItem',
            params: { id: item.id },
            query: { name: item.name, type: item.typeName, status: item.status }
          })
      }
    ],
    recordRecent: true,
    run: () => void router.push({ name: 'listingDetail', params: { id: item.id } })
  }))
}

export function buildDocItems(
  catalogs: Readonly<Partial<Record<DocsSection, DocCatalogView>>>,
  t: Translate,
  router: Router
): PaletteItem[] {
  const items: PaletteItem[] = []
  for (const section of DOCS_NEW_SECTIONS) {
    const catalog = catalogs[section]
    if (!catalog) continue
    const sectionName = t(`devdocs.sections.${section}`)
    for (const entry of catalog.pages) {
      items.push({
        id: `doc:${section}:${entry.path}`,
        group: 'docs',
        title: entry.title,
        subtitle: sectionName,
        icon: BookOpen,
        keywords: [
          section,
          sectionName,
          entry.path,
          ...entry.headers.slice(0, 6).map((h) => h.title)
        ],
        run: () =>
          void router.push({
            name: 'devdocs',
            params: { section },
            query: { page: entry.path }
          })
      })
    }
  }
  return items
}
