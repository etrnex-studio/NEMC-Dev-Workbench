/** 模拟审查的纯逻辑：规则表与出处、白名单、差异表、各阶段检查、启动脚本的配置与输出、路径映射（docs/architecture/review.md）。 */
export { firstFailing, reviewPackage, sortFindings, type PackageReview } from './check'
export type { ReviewFinding } from './finding'
export { mapFindings } from './layout'
export { pythonFindings } from './python/findings'
export {
  launcherConfig,
  readLauncherOutput,
  type LauncherConfig,
  type LauncherOutput
} from './python/launcher'
export { readPackageTree } from './tree'
