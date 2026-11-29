/** 压缩包导入与从平台组件创建的服务操作：选择或下载文件 → 解压识别 → 确认后导入。 */
import { randomUUID } from 'node:crypto'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { fail, isOk, ok, type Result, mapOk } from '@workbench/shared'
import type { ArchivePlanView, ProjectCard } from '../../../../shared/dto/projects'
import { ARCHIVE_EXTENSIONS, importArchive, planArchive } from './projects.archive'
import type { Core } from '../projects.core'
import type { ImportChoice } from '../projects.schema'

export interface ArchiveOps {
  planArchive(componentId: string | null): Promise<Result<ArchivePlanView>>
  platformFetch(componentId: string): Promise<Result<ArchivePlanView>>
  importArchive(input: ImportChoice): Promise<Result<ProjectCard>>
}

async function tmpDir(core: Core): Promise<Result<string>> {
  const paths = await core.deps.library.paths()
  return mapOk(paths, (v) => v.tmp)
}

export function archiveOps(core: Core): ArchiveOps {
  const { deps, fs, archives, withIndex, cardOf } = core
  return {
    async planArchive(componentId) {
      const tmp = await tmpDir(core)
      if (!isOk(tmp)) return tmp
      const file = await deps.chooseFile('importArchive', ARCHIVE_EXTENSIONS)
      if (!isOk(file)) return file
      return planArchive({ fs, tmp: tmp.value, plans: archives }, { file: file.value, componentId })
    },
    async platformFetch(componentId) {
      const tmp = await tmpDir(core)
      if (!isOk(tmp)) return tmp
      const file = join(tmp.value, `download-${randomUUID()}.zip`)
      try {
        const done = await deps.platform.download(componentId, file)
        if (!isOk(done)) return done
        deps.logger.info('projects', '已下载平台组件的资源包')
        const input = { file, componentId, fileName: done.value.fileName }
        return await planArchive({ fs, tmp: tmp.value, plans: archives }, input)
      } finally {
        await rm(file, { force: true })
      }
    },
    importArchive: ({ planId, name, initGit, type }) =>
      withIndex(async (index) => {
        const plan = archives.take(planId)
        if (!plan) return fail('invalid', '导入计划已过期，请重新选择', { code: 'plan_expired' })
        const done = await importArchive(deps, index, { plan, name, initGit, type })
        if (!isOk(done)) return done
        deps.publishChanged?.({ projectId: done.value.entry.id })
        return ok(await cardOf(index, done.value.entry))
      })
  }
}
