/** 组合根的本地资源部分：Git 与 GitHub、资源库、项目、开发包、开发测试、模拟审查与存储；模块之间只经这里的端口协作。 */
import { join } from 'node:path'
import { mapOk, type Result } from '@workbench/shared'
import { PACKAGE_LIMITS } from '@workbench/workspace-core'
import { app, session } from 'electron'
import { createDevTestModules } from './bootstrap-devtest'
import { TOOLKITS_DIR } from './bootstrap-toolkits'
import { findExecutable, hostInfo } from './infra/executables'
import type { DialogTitle, FileDialogs } from './infra/file-dialogs'
import { encodeImage } from './infra/image-codec'
import { createJsonStore } from './infra/json-store'
import { launchDetached } from './infra/launch-detached'
import { currentLogFile, type Logger } from './infra/logger'
import { createMcStudioLocator } from './infra/mcstudio-locator'
import type { AppPaths } from './infra/paths'
import { runProcess, runStreaming } from './infra/process-runner'
import type { SecretStore } from './infra/secret-store'
import { openPath, trashPath } from './infra/shell-paths'
import type { VsCodeLauncher } from './infra/vscode-launcher'
import { createWebApi } from './infra/web-api'
import { extractZip, zipBudget } from './infra/zip-archive'
import type { Publish } from './ipc/events'
import { lateBound } from './late-bound'
import { createDevPacksModule } from './modules/devpacks'
import { createGitModule } from './modules/git'
import { createGithubModule, GITHUB_PREFIXES } from './modules/github'
import { createLibraryModule } from './modules/library'
import {
  createProjectsModule,
  emptyProjectIndex,
  projectIndexSchema,
  type ProjectsDeps,
  type ProjectsService
} from './modules/projects'
import type { PythonEnvService } from './modules/python-env'
import { createReviewModule, REVIEW_DIR } from './modules/review'
import type { SettingsService } from './modules/settings'
import { createStorageModule, storageRootOf } from './modules/storage'
import { TESTING_DIR, type TestData, type TestingControl } from './modules/testing'
import type { RendererEntry } from './windows/main-window'
import { openExternalSafely } from './windows/security'

type ChooseDir = (title: DialogTitle) => ReturnType<FileDialogs['choosePath']>

/** Git 与 GitHub：Git 路径保存在设置里，GitHub 令牌经 safeStorage 加密保存。 */
export function createVcsModules(
  paths: AppPaths,
  logger: Logger,
  deps: { settings: SettingsService; dialogs: FileDialogs; secrets: SecretStore }
) {
  const git = createGitModule({
    run: runProcess,
    stream: runStreaming,
    find: findExecutable,
    host: hostInfo(),
    customPath: {
      get: async () => (await deps.settings.get()).gitPath,
      set: async (gitPath) => void (await deps.settings.update({ gitPath }))
    },
    choose: () =>
      deps.dialogs.choosePath({
        title: 'gitExecutable',
        kind: 'file',
        extensions: process.platform === 'win32' ? ['exe'] : []
      })
  })
  const github = createGithubModule({
    clientId: __NW_GITHUB_CLIENT_ID__.trim(),
    api: createWebApi(GITHUB_PREFIXES),
    secrets: deps.secrets,
    openExternal: (url) => void openExternalSafely(url),
    logger
  })
  return { git, github }
}

interface LocalPorts {
  readonly paths: AppPaths
  readonly entry: RendererEntry
  readonly settings: SettingsService
  readonly dialogs: FileDialogs
  readonly editor: VsCodeLauncher
  readonly vcs: ReturnType<typeof createVcsModules>
  readonly identity: () => Promise<{ platformKey: string; name: string } | null>
  readonly publish: Publish
  readonly platform: ProjectsDeps['platform']
  readonly chooseSave: ProjectsDeps['chooseSave']
}

function createProjects(
  logger: Logger,
  p: LocalPorts & {
    chooseDir: ChooseDir
    library: ProjectsDeps['library']
    testing: ProjectsDeps['testing']
  }
) {
  return createProjectsModule({
    library: p.library,
    openIndex: (file) =>
      createJsonStore({ file, schema: projectIndexSchema, defaults: emptyProjectIndex, logger }),
    repo: () => p.vcs.git.service.repo(),
    github: p.vcs.github.service,
    identity: p.identity,
    locateMcStudio: createMcStudioLocator(runProcess),
    chooseDir: p.chooseDir,
    chooseFile: (title, extensions) =>
      p.dialogs.choosePath({ title, kind: 'file', extensions: [...extensions] }),
    chooseSave: p.chooseSave,
    platform: p.platform,
    images: { encode: encodeImage },
    openPath,
    editor: p.editor,
    trash: trashPath,
    testing: p.testing,
    publish: (progress) => p.publish('projects:import-progress', progress),
    publishClone: (progress) => p.publish('projects:clone-progress', progress),
    publishChanged: (change) => p.publish('projects:changed', change),
    appVersion: app.getVersion(),
    logger
  })
}

function createDevPacks(logger: Logger, p: LocalPorts & { chooseDir: ChooseDir }) {
  return createDevPacksModule({
    platform: process.platform,
    locate: createMcStudioLocator(runProcess),
    settings: p.settings,
    chooseDir: () => p.chooseDir('devpackDir'),
    openPath,
    launch: launchDetached,
    publish: (progress) => p.publish('devpacks:verify-progress', progress),
    logger
  })
}

/** 存储总览：测试数据由开发测试模块统计与清理，开发套件与测试数据随存储位置一起迁移。 */
function createStorage(
  p: LocalPorts & { chooseDir: ChooseDir },
  input: {
    libraryRoot: () => ReturnType<ReturnType<typeof createLibraryModule>['root']>
    testData: TestData
  }
) {
  return createStorageModule({
    settings: p.settings,
    libraryRoot: input.libraryRoot,
    chooseDir: () => p.chooseDir('storageRoot'),
    openPath,
    testData: input.testData,
    movable: [TESTING_DIR, TOOLKITS_DIR, REVIEW_DIR],
    toolkitsDir: TOOLKITS_DIR,
    appLogsDir: p.paths.logsDir,
    cacheDirs: async () => [p.paths.docsCacheDir],
    chromiumCache: {
      size: () => session.defaultSession.getCacheSize(),
      clear: () => session.defaultSession.clearCache()
    },
    currentAppLog: currentLogFile
  })
}

/** 启动脚本随应用发布在 resources/review/；打包后位于 app.asar.unpacked 中，Python 才能直接读取。 */
const REVIEW_LAUNCHER = join(__dirname, '../../resources/review/review_launcher.py').replace(
  /app\.asar([\\/])/,
  'app.asar.unpacked$1'
)

/** 模拟审查：经端口使用项目的打包、资源库的 tmp/、存储根目录与 Python 环境。 */
function createReview(
  logger: Logger,
  p: LocalPorts,
  input: {
    projects: ProjectsService
    tmpRoot: () => Promise<Result<string>>
    storageRoot: () => Promise<Result<string>>
    python: PythonEnvService
  }
) {
  return createReviewModule({
    projects: {
      packageForReview: (id, target, signal) => input.projects.packageForReview(id, target, signal),
      dirOf: async (id) => mapOk(await input.projects.packsOf(id), (v) => v.dir)
    },
    tmpRoot: input.tmpRoot,
    storageRoot: input.storageRoot,
    python: input.python,
    // 与打包相同的上限：能推送的项目也能审查
    extract: (zip, dest, signal) => extractZip(zip, dest, zipBudget(PACKAGE_LIMITS, signal)),
    launcher: REVIEW_LAUNCHER,
    publish: (progress) => p.publish('review:progress', progress),
    openInEditor: p.editor.goto,
    openPath,
    logger
  })
}

/** 本地资源：创建顺序即依赖顺序（资源库 → 项目、开发包 → 开发测试 → 模拟审查、存储总览），没有延后接上的引用。 */
export function createLocalModules(logger: Logger, p: LocalPorts) {
  const chooseDir: ChooseDir = (title) => p.dialogs.choosePath({ title, kind: 'directory' })
  const library = createLibraryModule({
    host: hostInfo(),
    execPath: process.execPath,
    settings: p.settings,
    chooseDir: () => chooseDir('libraryDir'),
    openPath
  })
  const ports = { ...p, chooseDir }
  const testingControl = lateBound<TestingControl>('开发测试模块')
  const projects = createProjects(logger, {
    ...ports,
    library: library.service,
    testing: {
      hasRunning: (id) => testingControl.get().hasRunning(id),
      stopForProject: (id) => testingControl.get().stopAll(id)
    }
  })
  const devpacks = createDevPacks(logger, ports)
  const storageRoot = storageRootOf({ settings: p.settings, libraryRoot: library.root })
  const { mcdk, tracy, pythonEnv, testing } = createDevTestModules({
    ...p,
    logger,
    openInEditor: p.editor.goto,
    storageRoot,
    projects: projects.service,
    devpacks: devpacks.service
  })
  testingControl.set(testing.control)
  const review = createReview(logger, p, {
    projects: projects.service,
    tmpRoot: async () => mapOk(await library.service.paths(), (v) => v.tmp),
    storageRoot,
    python: pythonEnv.service
  })
  const storage = createStorage(ports, { libraryRoot: library.root, testData: testing.testData })
  const list = [library, projects, devpacks, mcdk, tracy, pythonEnv, testing, review, storage]
  return {
    list,
    projects: projects.service,
    devpacks: devpacks.service,
    testingControl: testing.control,
    /** 启动时清理上次中断留下的临时目录。 */
    start: () => Promise.all([review.service.sweep(), pythonEnv.service.sweep()]),
    /** 退出时结束模拟审查与 pip 的子进程。 */
    stop: () => {
      review.service.stopAll()
      pythonEnv.service.cancelInstall()
    }
  }
}
