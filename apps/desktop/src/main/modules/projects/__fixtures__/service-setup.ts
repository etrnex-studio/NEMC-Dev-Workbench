/** 项目服务测试共用：临时资源库、假的 Git 与各端口的默认实现。 */
import { mkdir, mkdtemp, readdir, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { vi } from 'vitest'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import { createMemoryStore, type JsonStore } from '../../../infra/json-store'
import type { ProjectsDeps, RepoPort } from '../projects.ports'
import { emptyProjectIndex, type ProjectIndexFile } from '../projects.schema'
import { createProjectsService, type ProjectsService } from '../projects.service'

const temps: string[] = []
/** 测试结束后要删除的目录（例如被测试移走的目录）。 */
export const trackTemp = (dir: string): void => void temps.push(dir)
export const temp = async (prefix: string) => {
  const dir = await mkdtemp(join(tmpdir(), prefix))
  temps.push(dir)
  return dir
}
/** 删除本次测试建立的临时目录；在 afterEach 中调用。 */
export async function cleanupTemps(): Promise<void> {
  for (const dir of temps.splice(0)) await rm(dir, { recursive: true, force: true })
}
export const readdirSafe = (p: string) => readdir(p).catch(() => [] as string[])
export const exists = (p: string) =>
  stat(p).then(
    () => true,
    () => false
  )

const memoryStore = (): JsonStore<ProjectIndexFile> => createMemoryStore(emptyProjectIndex())

/** 假的 Git：记录调用，状态按是否初始化过返回。 */
function fakeRepo(): RepoPort & { calls: string[] } {
  const calls: string[] = []
  const repos = new Set<string>()
  return {
    calls,
    status: async (dir) =>
      ok({
        isRepo: repos.has(dir),
        branch: 'main',
        changes: 0,
        ahead: 0,
        behind: 0,
        hasCommits: true,
        remote: null,
        root: repos.has(dir) ? dir : null,
        lastCommit: null,
        files: []
      }),
    init: async (dir) => {
      calls.push('init')
      repos.add(dir)
      return ok(null)
    },
    commitAll: async () => (calls.push('commit'), ok(null)),
    setRemote: async (_dir, url) => (calls.push(`remote:${url}`), ok(null)),
    removeRemote: async () => (calls.push('remote-remove'), ok(null)),
    push: async () => ok(null),
    clone: async () => fail('invalid', 'x')
  }
}

export async function setup(
  chosen: () => Result<string> = () => fail('invalid', '已取消', { code: 'cancelled' }),
  overrides: Partial<ProjectsDeps> = {}
) {
  const root = await temp('nw-lib-')
  for (const d of ['projects', 'index', 'tmp']) await mkdir(join(root, d))
  const repo = fakeRepo()
  const deps: ProjectsDeps = {
    library: {
      status: async () => ({ configured: true, path: root, exists: true }),
      paths: async () =>
        ok({
          root,
          projects: join(root, 'projects'),
          index: join(root, 'index'),
          tmp: join(root, 'tmp')
        })
    },
    openIndex: () => memoryStore(),
    repo: async () => repo,
    github: { token: async () => null, createRepo: async () => fail('invalid', 'x') },
    identity: async () => ({ platformKey: 'a'.repeat(64), name: '像素工坊' }),
    locateMcStudio: async () => null,
    chooseDir: async () => chosen(),
    openPath: vi.fn(async () => {}),
    editor: { find: async () => null, open: async () => ok(null) },
    chooseFile: async () => fail('invalid', '已取消', { code: 'cancelled' }),
    chooseSave: async () => fail('invalid', '已取消', { code: 'cancelled' }),
    platform: {
      download: async () => fail('invalid', '演示', { code: 'demo' }),
      componentImage: async () => fail('invalid', '演示', { code: 'demo' }),
      componentImages: async () => fail('invalid', '演示', { code: 'demo' })
    },
    // 测试中不解码图片：原样返回，尺寸记为 1×1
    images: { encode: (bytes) => ({ bytes, width: 1, height: 1 }) },
    trash: vi.fn(async () => ok(null)),
    publish: vi.fn(),
    publishClone: vi.fn(),
    appVersion: '0.0.0',
    logger: { debug() {}, info() {}, warn() {}, error() {} },
    ...overrides
  }
  return { root, repo, deps, service: createProjectsService(deps) }
}

export const manifest = (type: string) =>
  JSON.stringify({
    format_version: 2,
    header: {
      name: 'Pack',
      description: '',
      uuid: '11111111-1111-4111-8111-111111111111',
      version: [1, 2, 0]
    },
    modules: [{ type, uuid: '22222222-2222-4222-8222-222222222222', version: [1, 2, 0] }]
  })

/** 用模板新建一个带行为包与资源包的附加包项目。 */
export async function createProject(service: ProjectsService, name: string) {
  const made = await service.create({
    name,
    description: '',
    type: 'addon',
    namespace: 'demo',
    includeBehavior: true,
    includeResource: true,
    initGit: false,
    world: null
  })
  if (!isOk(made)) throw new Error(made.message)
  return made.value
}
