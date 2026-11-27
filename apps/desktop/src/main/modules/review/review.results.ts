/** 上次结果：<存储根>/review/<项目 ID>/last.json（不进项目，不随 Git 提交）。 */
import { join } from 'node:path'
import { isOk } from '@workbench/shared'
import type { ReviewResult } from '../../../shared/dto/review'
import { createJsonStore } from '../../infra/json-store'
import type { ReviewDeps } from './review.ports'
import { resultSchema } from './review.schema'

/** 存储根目录下放审查结果的目录。 */
export const REVIEW_DIR = 'review'

async function storeOf(deps: Pick<ReviewDeps, 'storageRoot' | 'logger'>, projectId: string) {
  const root = await deps.storageRoot()
  if (!isOk(root)) {
    deps.logger.warn('review', `存储根目录不可用，审查结果没有保存：${root.message}`)
    return null
  }
  return createJsonStore<ReviewResult | null>({
    file: join(root.value, REVIEW_DIR, projectId, 'last.json'),
    schema: resultSchema.nullable(),
    defaults: () => null,
    logger: deps.logger
  })
}

export function lastResults(deps: Pick<ReviewDeps, 'storageRoot' | 'logger'>) {
  return {
    async read(projectId: string): Promise<ReviewResult | null> {
      const result = await (await storeOf(deps, projectId))?.read()
      return result && result.projectId === projectId ? result : null
    },
    async write(result: ReviewResult): Promise<void> {
      await (await storeOf(deps, result.projectId))?.write(result)
    }
  }
}
