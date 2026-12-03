import { join } from 'node:path'
import {
  copyPlanned,
  loadBedrockProject,
  MC_STUDIO_SKIP,
  newProjectId,
  PLAN_FILE_LIMIT,
  planFiles,
  scanWorks,
  workbenchFromMcStudio,
  type FileSystemPort,
  type WorkCandidate,
  type WorkbenchFile
} from '@workbench/workspace-core'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type {
  ImportSummary,
  McStudioScanView,
  McStudioWorkView
} from '../../../../shared/dto/projects'
import { initRepo, newEntry, ownerFor, stageAndMove } from './projects.create'
import type { IndexAccess } from '../projects.index'
import { writeMarker } from '../projects.marker'
import type { ProjectsDeps } from '../projects.ports'
import type { ProjectEntry } from '../projects.schema'

/** 最近一次扫描的作品；界面只拿到 key，导入时按 key 取回，界面不能传入任意目录。 */
export interface ScanCache {
  works: Map<string, WorkCandidate>
  /** 用户经对话框选择过的目录；之后的“重新扫描”继续扫描它，而不是回到自动检测的目录。 */
  chosenRoot?: string
}

const view = (key: string, w: WorkCandidate): McStudioWorkView => ({
  key,
  name: w.config.name || w.config.uid,
  typeName: w.config.typeName,
  type: 'type' in w.mapped ? w.mapped.type : null,
  unsupported: 'unsupported' in w.mapped ? w.mapped.unsupported : null,
  updatedAt: w.config.updatedAt,
  unsaved: w.unsavedChanges,
  customDirMissing: w.customDirMissing,
  contentDir: w.contentDir,
  hasGit: w.hasGit
})

/** 扫描官方工作站的作品；choose 为 true 时由用户选择目录（可以是下载目录或其中的 work 目录）。 */
export async function scanMcStudio(
  deps: ProjectsDeps,
  input: { choose: boolean; fs: FileSystemPort; cache: ScanCache }
): Promise<Result<McStudioScanView>> {
  let root: string
  let detectedBy: McStudioScanView['detectedBy']
  if (input.choose) {
    const chosen = await deps.chooseDir('mcstudioDownloads')
    if (!isOk(chosen)) return chosen
    root = chosen.value
    detectedBy = 'user'
    input.cache.chosenRoot = root
  } else if (input.cache.chosenRoot) {
    root = input.cache.chosenRoot
    detectedBy = 'user'
  } else {
    const found = await deps.locateMcStudio()
    if (!found) return fail('invalid', '没有找到官方工作站的下载目录', { code: 'mcstudio_missing' })
    root = found.downloadPath
    detectedBy = found.source
  }
  const workRoot = (await input.fs.exists(join(root, 'work'))) ? join(root, 'work') : root
  const works = await scanWorks(workRoot, input.fs)
  input.cache.works = new Map(works.map((w, i) => [String(i), w]))
  return ok({ root, detectedBy, works: works.map((w, i) => view(String(i), w)) })
}

async function importOne(
  deps: ProjectsDeps,
  ctx: { index: IndexAccess; fs: FileSystemPort; key: string; initGit: boolean },
  work: WorkCandidate
): Promise<Result<ProjectEntry>> {
  if (!('type' in work.mapped))
    return fail('invalid', work.mapped.unsupported, {
      code: 'mcstudio_unsupported',
      params: { reason: work.mapped.unsupported }
    })
  const structure = await loadBedrockProject(work.contentDir, ctx.fs, {
    authority: { source: 'mcstudio', type: work.mapped.type }
  })
  // 作品已是仓库时连同 .git 一起复制，保留历史与远程，导入后不再初始化或提交
  const plan = await planFiles(
    { root: work.contentDir, skip: MC_STUDIO_SKIP, includeGit: work.hasGit },
    ctx.fs
  )
  // 只复制一部分会让项目（尤其是 .git）残缺，超过上限时整个作品不导入
  if (plan.truncated)
    return fail('invalid', `文件超过 ${PLAN_FILE_LIMIT} 个，没有导入`, {
      code: 'mcstudio_too_many_files',
      params: { limit: PLAN_FILE_LIMIT }
    })
  const report = (done: number, state: 'copying' | 'done' = 'copying') =>
    deps.publish({ key: ctx.key, state, done, total: plan.totalFiles, message: '' })
  const base = workbenchFromMcStudio(work, structure, {
    id: newProjectId(),
    workbenchVersion: deps.appVersion
  })
  const workbench: WorkbenchFile = { ...base, owner: await ownerFor(deps) }
  const moved = await stageAndMove(ctx.index, workbench.name, async (staging) => {
    await copyPlanned({
      from: work.contentDir,
      to: staging,
      files: plan.files,
      dirs: plan.dirs,
      onProgress: (done) => report(done)
    })
    await writeMarker(staging, workbench)
    return ok(null)
  })
  if (!isOk(moved)) return moved
  const entry = newEntry(workbench, { kind: 'library', dir: moved.value.dir })
  await ctx.index.update((f) => ({ ...f, projects: [...f.projects, entry] }))
  if (ctx.initGit && !work.hasGit) {
    await initRepo(await deps.repo(), moved.value.path, '导入自 MC Studio')
  }
  report(plan.totalFiles, 'done')
  return ok(entry)
}

/** 按顺序逐个导入；单个失败不影响其余作品，结果汇总返回。 */
export async function importMcStudio(
  deps: ProjectsDeps,
  input: {
    keys: readonly string[]
    initGit: boolean
    index: IndexAccess
    fs: FileSystemPort
    cache: ScanCache
  }
): Promise<{ entries: ProjectEntry[]; failed: ImportSummary['failed'] }> {
  const entries: ProjectEntry[] = []
  const failed: ImportSummary['failed'][number][] = []
  for (const key of input.keys) {
    const work = input.cache.works.get(key)
    if (!work) {
      failed.push({ key, name: key, message: '扫描结果已过期，请重新扫描' })
      continue
    }
    const result = await importOne(deps, { ...input, key }, work).catch(
      (error: unknown): Result<ProjectEntry> =>
        fail('internal', `导入失败（${(error as NodeJS.ErrnoException).code ?? 'io'}）`)
    )
    if (isOk(result)) entries.push(result.value)
    else {
      const reason = { message: result.message, code: result.code, params: result.params }
      failed.push({ key, name: work.config.name, ...reason })
      deps.publish({ key, state: 'failed', done: 0, total: 0, ...reason })
    }
  }
  return { entries, failed }
}
