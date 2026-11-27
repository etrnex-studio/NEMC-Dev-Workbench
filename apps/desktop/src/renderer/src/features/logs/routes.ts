import type { RouteRecordRaw } from 'vue-router'
import { TOOL_ROUTES } from '../../../../shared/tool-routes'

/** 日志与调试、性能分析：在独立的系统窗口中打开（主进程 windows/），不带应用外壳。 */
export const logsRoutes: RouteRecordRaw[] = [
  {
    path: TOOL_ROUTES.logs,
    name: 'logWindow',
    component: () => import('./views/LogWindowView.vue'),
    meta: { titleKey: 'logs.title', bare: true }
  },
  {
    path: TOOL_ROUTES.perf,
    name: 'perfWindow',
    component: () => import('./views/PerfWindowView.vue'),
    meta: { titleKey: 'logs.perf.title', bare: true }
  }
]
