/**
 * 官方工作站（MC Studio）使用、网页端不调用的端点，用途见 docs/architecture/project-management.md §5.6。
 */
import type { Endpoint, PathArg } from './endpoint'

/** content · GET：组件的资源包；成功时响应体就是文件，失败时为业务包络。e 为类别（pe），t 为组件 ID。 */
export const downloadResUrl = {
  board: 'content',
  name: 'downloadResUrl',
  method: 'GET',
  methodVerified: true,
  path: (e: PathArg, t: PathArg): string =>
    'items/' + encodeURIComponent(e) + '/' + encodeURIComponent(t) + '/download_res_url'
} satisfies Endpoint
