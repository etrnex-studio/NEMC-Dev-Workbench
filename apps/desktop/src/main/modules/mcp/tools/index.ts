/** MCP 工具目录：按分组排列，设置页与 tools/list 都按这个顺序。 */
import {
  testingExecute,
  testingJsonUi,
  testingLogs,
  testingPerfResult,
  testingPerfStart
} from './testing/debug.tools'
import type { McpTool } from './define'
import { docsRead, docsSearch, docsSearchText } from './docs.tools'
import { incomeOrders, incomeSettlements } from './data/income.tools'
import {
  projectSetCover,
  projectSetRemote,
  projectUpdateInfo,
  projectUpdatePacks
} from './projects/project-edit.tools'
import {
  platformComments,
  platformDeveloper,
  platformItemDetail,
  platformItems,
  platformMessages,
  platformPlayerFeedback,
  platformReviewFeedback
} from './platform/platform.tools'
import {
  platformMarkMessagesRead,
  platformReplyComment,
  platformReplyFeedback
} from './platform/platform-write.tools'
import {
  projectAddDependency,
  projectDetail,
  projectRemoveDependency,
  projectsList
} from './projects/projects.tools'
import { projectReview, projectReviewResult } from './projects/review.tools'
import {
  testingDelete,
  testingLaunch,
  testingReload,
  testingRestore,
  testingSaves,
  testingSnapshot,
  testingStop
} from './testing/saves.tools'
import { statsPerformance, statsRefunds } from './data/stats-detail.tools'
import { statsByItem, statsDaily, statsItem, statsMonthly, statsOverview } from './data/stats.tools'
import { workbenchStatus } from './workbench.tools'

export const MCP_TOOLS: readonly McpTool[] = [
  workbenchStatus,
  projectsList,
  projectDetail,
  projectAddDependency,
  projectRemoveDependency,
  projectUpdateInfo,
  projectUpdatePacks,
  projectSetRemote,
  projectSetCover,
  projectReview,
  projectReviewResult,
  testingSaves,
  testingLaunch,
  testingStop,
  testingReload,
  testingLogs,
  testingExecute,
  testingJsonUi,
  testingPerfStart,
  testingPerfResult,
  testingSnapshot,
  testingRestore,
  testingDelete,
  platformItems,
  platformItemDetail,
  platformReviewFeedback,
  platformPlayerFeedback,
  platformComments,
  platformMessages,
  platformDeveloper,
  platformReplyFeedback,
  platformReplyComment,
  platformMarkMessagesRead,
  statsOverview,
  statsDaily,
  statsByItem,
  statsMonthly,
  statsItem,
  statsRefunds,
  statsPerformance,
  incomeSettlements,
  incomeOrders,
  docsSearch,
  docsSearchText,
  docsRead
]

export {
  defineTool,
  descriptorOf,
  describeIssues,
  renderOutput,
  type McpTool,
  type ToolContext
} from './define'
