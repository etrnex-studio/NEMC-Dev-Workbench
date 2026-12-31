import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { vi } from 'vitest'
import { ok } from '@workbench/shared'
import { type ProjectUploadPlan } from '@workbench/workspace-core'
import type { PythonEnvStatus } from '../../../../shared/dto/python-env'
import type { ProcessResult } from '../../../infra/process-runner'
import type { ReviewDeps } from '../review.ports'

export type RunIsolated = ReviewDeps['python']['runIsolated']

type ModuleState = PythonEnvStatus['modules'][number]['state']

/** Python 环境的检测结果；默认是模块齐全的 2.7。 */
export function pythonStatus(
  over: Partial<PythonEnvStatus> = {},
  modules: {
    pylint?: ModuleState
    pylintVersion?: string | null
    astroidVersion?: string | null
    sdk?: ModuleState
  } = {}
): PythonEnvStatus {
  const pylintState = modules.pylint ?? 'installed'
  const pylintPresent = pylintState === 'installed' || pylintState === 'outdated'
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
        version:
          modules.pylintVersion !== undefined
            ? modules.pylintVersion
            : pylintPresent
              ? '1.9.3'
              : null,
        astroidVersion:
          modules.astroidVersion !== undefined
            ? modules.astroidVersion
            : pylintPresent
              ? '1.6.5'
              : null,
        state: pylintState,
        error: null,
        target: '1.9.3',
        targetAstroid: '1.6.5'
      },
      {
        id: 'sdk',
        name: 'mc-netease-sdk',
        version: '3.10.0.81573',
        astroidVersion: null,
        state: modules.sdk ?? 'installed',
        error: null,
        target: null,
        targetAstroid: null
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

const PACK_ROOTS = ['behavior_pack', 'resource_pack']

function buildMemoryPlan(files: Readonly<Record<string, string>>): ProjectUploadPlan {
  const dirs = new Set<string>()
  const fileMap = new Map<string, Uint8Array>()
  for (const [raw, content] of Object.entries(files)) {
    const clean = raw.endsWith('/') ? raw.slice(0, -1) : raw
    const parts = clean.split('/')
    for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'))
    if (raw.endsWith('/')) dirs.add(clean)
    else fileMap.set(clean, Buffer.from(content, 'utf8'))
  }
  const treeEntries = [
    ...[...dirs].map((path) => ({ path, dir: true, size: 0 })),
    ...[...fileMap.entries()].map(([path, buf]) => ({ path, dir: false, size: buf.length }))
  ].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  const bytes = [...fileMap.values()].reduce((sum, b) => sum + b.length, 0)
  return {
    type: 'addon',
    layout: 'upload',
    entries: [],
    files: fileMap.size,
    bytes,
    projectPathOf: (path) =>
      PACK_ROOTS.some((r) => path === r || path.startsWith(`${r}/`)) ? path : null,
    toPackageTree: () => ({
      entries: treeEntries,
      read: async (path, maxBytes) => {
        const buf = fileMap.get(path)
        return buf ? buf.subarray(0, maxBytes) : null
      }
    }),
    async materializeFiles(dest, uploadPaths) {
      for (const path of uploadPaths) {
        const buf = fileMap.get(path)
        if (!buf) continue
        const target = join(dest, ...path.split('/'))
        await mkdir(dirname(target), { recursive: true })
        await writeFile(target, buf)
      }
    }
  }
}

/** 假的依赖：直接提供内存中的上传布局投影；packageGate 解决后才完成，用来测试运行中状态与取消。 */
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
      prepareReviewPlan: vi.fn(async () => {
        await o.packageGate
        return ok(buildMemoryPlan(o.files ?? ADDON_FILES))
      }),
      dirOf: vi.fn(async () => ok(join(root, 'project')))
    },
    tmpRoot: async () => ok(join(root, 'library', 'tmp')),
    storageRoot: async () => ok(join(root, 'storage')),
    python: {
      status: async () => o.status ?? pythonStatus({ state: 'missing', path: null }),
      runIsolated: o.run ?? vi.fn<RunIsolated>(async () => processResult(1))
    },
    launcher: 'review_launcher.py',
    publish: vi.fn(),
    openInEditor: vi.fn(async () => ok(null)),
    openPath: vi.fn(async () => undefined),
    logger: { debug() {}, info() {}, warn() {}, error() {} }
  }
  return deps
}
