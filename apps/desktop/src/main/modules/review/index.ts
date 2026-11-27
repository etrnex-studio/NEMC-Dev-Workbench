/** review 模块：模拟审查（按推送的方式打包、逐阶段检查、运行 Python 启动脚本）与上次结果（docs/architecture/review.md）。 */
import { reviewRoutes } from './review.ipc'
import type { ReviewDeps } from './review.ports'
import { createReviewService } from './review.service'

export type { ReviewDeps } from './review.ports'
export { REVIEW_DIR } from './review.results'

export function createReviewModule(deps: ReviewDeps) {
  const service = createReviewService(deps)
  return { service, routes: reviewRoutes(service) }
}
