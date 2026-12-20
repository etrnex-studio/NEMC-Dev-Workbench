/**
 * webapp 模块：网页端除平台功能页以外的功能，每个子目录对应 shared/ipc/areas 中的一个契约分区。
 * 职责与目录见 docs/architecture/source-layout.md §3.2。
 */
import { analyticsRoutes } from './analytics/analytics.ipc'
import { communityRoutes } from './community/community.ipc'
import { developerRoutes } from './developer/developer.ipc'
import { editorRoutes } from './editor/editor.ipc'
import { createEditorUploads } from './editor/editor.uploads'
import { incentiveRoutes } from './incentive/incentive.ipc'
import { incomeRoutes } from './income/income.ipc'
import { listingRoutes } from './listing/listing.ipc'
import { resourcesRoutes } from './resources/resources.ipc'
import { shellRoutes } from './shell/shell.ipc'
import type { WebappContext, WebappDeps } from './webapp.context'
import { createPlatformImageDownloader } from './webapp.cover-download'
import { createPackageDownloader } from './webapp.package-download'

export type { WebappDeps } from './webapp.context'

export function createWebappModule(deps: WebappDeps) {
  const ctx: WebappContext = { gate: deps.gate, deps }
  const uploads = createEditorUploads(ctx)
  const routes = [
    ...shellRoutes(ctx),
    ...listingRoutes(ctx),
    ...editorRoutes(ctx, uploads),
    ...resourcesRoutes(ctx, uploads),
    ...analyticsRoutes(ctx),
    ...incomeRoutes(ctx),
    ...communityRoutes(ctx),
    ...developerRoutes(ctx, deps.issueApproval),
    ...incentiveRoutes(ctx)
  ]
  return {
    routes,
    projectPlatform: {
      download: createPackageDownloader(deps),
      ...createPlatformImageDownloader(deps)
    }
  }
}
