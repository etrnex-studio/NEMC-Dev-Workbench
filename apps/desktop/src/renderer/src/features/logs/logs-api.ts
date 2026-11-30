import type { CodeSide } from '../../../../shared/dto/logs'
import type { TestReloadKind } from '../../../../shared/dto/testing'
import { invoke } from '../../ipc/invoke'

/** 日志窗口的 IPC 调用；组件只通过这里访问主进程。 */
export const logsApi = {
  sources: () => invoke('logs:sources', null),
  read: (sourceId: string, since: number) => invoke('logs:read', { sourceId, since }),
  dismiss: (sourceId: string) => invoke('logs:dismiss', { sourceId }),
  exportSource: (sourceId: string) => invoke('logs:export', { sourceId }),
  openFolder: (sourceId: string) => invoke('logs:open-folder', { sourceId }),
  reload: (saveId: string, kind: TestReloadKind) => invoke('testing:reload', { saveId, kind }),
  stop: (saveId: string) => invoke('testing:stop', { saveId }),
  execute: (sourceId: string, code: string, side: CodeSide) =>
    invoke('logs:execute', { sourceId, code, side }),
  debugPanel: (open: boolean) => invoke('logs:debug-panel', { open }),
  sider: (collapsed: boolean, resize = true) => invoke('logs:sider', { collapsed, resize }),
  pin: (pinned: boolean) => invoke('logs:pin', { pinned }),
  openSource: (sourceId: string, file: string, line: number) =>
    invoke('logs:open-source', { sourceId, file, line }),
  jsonUiScreens: (sourceId: string) => invoke('logs:jsonui-screens', { sourceId }),
  jsonUiRoots: (sourceId: string, screen: string) =>
    invoke('logs:jsonui-roots', { sourceId, screen }),
  jsonUiChildren: (sourceId: string, screen: string, path: string) =>
    invoke('logs:jsonui-children', { sourceId, screen, path }),
  jsonUiNode: (sourceId: string, screen: string, path: string) =>
    invoke('logs:jsonui-node', { sourceId, screen, path }),
  openPerf: (sourceId: string) => invoke('perf:open-window', { sourceId }),
  perfDoctor: (sourceId: string) => invoke('perf:doctor', { sourceId }),
  perfStart: (sourceId: string, seconds: number) => invoke('perf:start', { sourceId, seconds }),
  perfStatus: (sourceId: string, jobId: string) => invoke('perf:status', { sourceId, jobId }),
  perfStop: (sourceId: string, jobId: string) => invoke('perf:stop', { sourceId, jobId }),
  perfResults: (sourceId: string) => invoke('perf:results', { sourceId }),
  perfDataset: (sourceId: string, jobId: string) => invoke('perf:dataset', { sourceId, jobId }),
  openTracy: (sourceId: string, jobId: string) => invoke('perf:open-tracy', { sourceId, jobId }),
  tracyLive: (sourceId: string) => invoke('perf:tracy-live', { sourceId })
}
