/** 命令面板的 IPC 出口：集中封装渲染进程调用，遵循 renderer-invoke-only-in-api 边界规则。 */
import type { Result } from '@workbench/shared'
import type { DocCatalogView, DocsSection } from '../../../../shared/dto/devdocs'
import type { ListingPage } from '../../../../shared/dto/listing'
import type { McpOverview } from '../../../../shared/dto/mcp'
import type { ProjectsOverview } from '../../../../shared/dto/projects'
import { subscribe } from '../../ipc/client'
import { invoke } from '../../ipc/invoke'

export const paletteApi = {
  projectsOverview: (): Promise<Result<ProjectsOverview>> => invoke('projects:overview', null),
  openProjectFolder: (id: string): Promise<Result<null>> => invoke('projects:open-folder', { id }),
  openProjectEditor: (id: string): Promise<Result<null>> => invoke('projects:open-editor', { id }),
  openLogsWindow: (): Promise<Result<null>> => invoke('logs:open-window', { sourceId: null }),
  devdocsCatalog: (section: DocsSection): Promise<Result<DocCatalogView>> =>
    invoke('devdocs:catalog', { section }),
  searchListing: (keyword: string): Promise<Result<ListingPage>> =>
    invoke('listing:list', {
      keyword,
      start: 0,
      span: 8,
      statuses: [],
      types: [],
      playPlan: null,
      sort: null
    }),
  mcpOverview: (): Promise<Result<McpOverview>> => invoke('mcp:overview', null),
  setMcpEnabled: (enabled: boolean): Promise<Result<McpOverview>> =>
    invoke('mcp:set-enabled', { enabled }),
  onProjectsChanged: (listener: () => void): (() => void) =>
    subscribe('projects:changed', () => listener()),
  onMcpChanged: (listener: (overview: McpOverview) => void): (() => void) =>
    subscribe('mcp:changed', listener)
}
