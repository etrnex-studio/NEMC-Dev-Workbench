import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { vi } from 'vitest'
import { ok } from '@workbench/shared'
import type { PythonEnvStatus } from '../../../../shared/dto/python-env'
import type { ProcessResult } from '../../../infra/process-runner'
import type { ReviewDeps, ReviewPackage } from '../review.ports'

export type RunIsolated = ReviewDeps['python']['runIsolated']

type ModuleState = PythonEnvStatus['modules'][number]['state']

/** Python 环境的检测结果；默认是模块齐全的 2.7。 */
export function pythonStatus(
  over: Partial<PythonEnvStatus> = {},
  modules: { pylint?: ModuleState; sdk?: ModuleState } = {}
): PythonEnvStatus {
  return {
    state: 'ready',
    path: 'C:/Python27/python.exe',
    source: 'auto',
    pythonVersion: '2.7.18',
    pip: true,
    modules: [
      {
        id: 'pylint',
        name: 'pylint',
        version: '1.9.5',
        state: modules.pylint ?? 'installed',
        error: null,
        target: '1.9.5'
      },
      {
        id: 'sdk',
        name: 'mc-netease-sdk',
        version: '3.10.0.81573',
        state: modules.sdk ?? 'installed',
        error: null,
        target: null
      }
    ],
    customPath: null,
    ...over
  }
}

export const processResult = (code: number | null, extra: Partial<ProcessResult> = {}) => ({
  code,
  stdout: '',
  stderr: '',
  error: null,
  ...extra
})

/** 附加包：一个带脚本的行为包与一个资源包。 */
const ADDON_FILES: Readonly<Record<string, string>> = {
  'behavior_pack/manifest.json': JSON.stringify({
    header: { uuid: 'b', version: [1, 0, 0], min_engine_version: [1, 18, 0] },
    modules: [{ type: 'data' }]
  }),
  'behavior_pack/entities/': '',
  'behavior_pack/scripts/modMain.py': 'import os\n',
  'resource_pack/manifest.json': JSON.stringify({
    header: { uuid: 'r', version: [1, 0, 0], min_engine_version: [1, 18, 0] },
    modules: [{ type: 'resources' }]
  }),
  'resource_pack/textures/': ''
}

const ADDON_CONTENT: ReviewPackage = {
  type: 'addon',
  packs: [
    { path: 'behavior_pack', kind: 'behavior' },
    { path: 'resource_pack', kind: 'resource' }
  ],
  world: null,
  files: 3,
  bytes: 100
}

async function writeFiles(dest: string, files: Readonly<Record<string, string>>): Promise<void> {
  for (const [path, content] of Object.entries(files)) {
    const target = join(dest, ...path.split('/'))
    if (path.endsWith('/')) await mkdir(target, { recursive: true })
    else {
      await mkdir(dirname(target), { recursive: true })
      await writeFile(target, content)
    }
  }
}

/**
 * 假的依赖：打包时写一个空文件，“解压”时直接写出 files 中的包内容；Python 环境按 status。
 * 推送的上传包在 packageGate 解决之后才完成，用来测试运行中的状态。
 */
export function reviewDeps(
  root: string,
  o: {
    files?: Readonly<Record<string, string>>
    status?: PythonEnvStatus
    /** Python 环境的隔离运行；默认以 1 退出。 */
    run?: RunIsolated
    packageGate?: Promise<void>
  } = {}
) {
  const deps: ReviewDeps = {
    projects: {
      packageForReview: vi.fn(async (_id: string, target: string) => {
        await o.packageGate
        await writeFile(target, '')
        return ok(ADDON_CONTENT)
      }),
      dirOf: vi.fn(async () => ok(join(root, 'project')))
    },
    tmpRoot: async () => ok(join(root, 'library', 'tmp')),
    storageRoot: async () => ok(join(root, 'storage')),
    python: {
      status: async () => o.status ?? pythonStatus({ state: 'missing', path: null }),
      runIsolated: o.run ?? vi.fn<RunIsolated>(async () => processResult(1))
    },
    extract: vi.fn(async (_zip: string, dest: string) => {
      await writeFiles(dest, o.files ?? ADDON_FILES)
      return ok(1)
    }),
    launcher: 'review_launcher.py',
    publish: vi.fn(),
    openInEditor: vi.fn(async () => ok(null)),
    openPath: vi.fn(async () => undefined),
    logger: { debug() {}, info() {}, warn() {}, error() {} }
  }
  return deps
}
