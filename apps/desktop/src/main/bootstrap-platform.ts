/** 组合根的开发者平台部分：账号会话、网页端功能与营销；平台读写门槛由会话模块按日志分类生成。 */
import { app, type BrowserWindow } from 'electron'
import type { FileDialogs } from './infra/file-dialogs'
import { fetchPlatformImage } from './infra/image-fetch'
import { imageSize } from './infra/image-size'
import { createJsonStore } from './infra/json-store'
import type { Logger } from './infra/logger'
import type { AppPaths } from './infra/paths'
import { createPlatformSessions } from './infra/platform-session'
import { createPublisher } from './ipc/events'
import type { LateBound } from './late-bound'
import { createMarketingModule } from './modules/marketing'
import type { ProjectsService } from './modules/projects'
import { accountsFileSchema, createSessionModule, emptyAccountsFile } from './modules/session'
import { createWebappModule } from './modules/webapp'
import { openLoginWindow } from './windows/login-window'

export function createSession(paths: AppPaths, logger: Logger, windows: () => BrowserWindow[]) {
  const sessions = createPlatformSessions(paths.userDataDir)
  return createSessionModule({
    store: createJsonStore({
      file: paths.accountsFile,
      schema: accountsFileSchema,
      defaults: emptyAccountsFile,
      logger
    }),
    sessions,
    publish: createPublisher(() => windows().map((w) => w.webContents)),
    openLoginWindow: (accountId) =>
      openLoginWindow({
        partition: sessions.partitionFor(accountId),
        parent: windows()[0],
        title: app.getName()
      }),
    logger
  })
}

/** 平台功能页与网页端功能；推送时的打包要用到项目模块，它在之后创建，经 projects 引用取用。 */
export function createPlatformModules(
  session: ReturnType<typeof createSession>,
  deps: { dialogs: FileDialogs; logger: Logger; projects: LateBound<ProjectsService> }
) {
  const marketing = createMarketingModule({
    gate: session.gate('marketing'),
    dialogs: deps.dialogs,
    imageSize
  })
  const webapp = createWebappModule({
    gate: session.gate('webapp'),
    logger: deps.logger,
    dialogs: deps.dialogs,
    imageSize,
    identity: session.activeIdentity,
    fetchImage: fetchPlatformImage,
    projectPackage: (id, componentId) => deps.projects.get().packageForPush(id, componentId),
    issueApproval: session.issueApproval
  })
  return { marketing, webapp }
}
