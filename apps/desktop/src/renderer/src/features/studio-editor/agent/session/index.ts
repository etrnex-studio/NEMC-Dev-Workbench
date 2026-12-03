/** Agent 会话状态机与适配器出口：导出组合式函数、IPC 客户端与适配器工厂。 */
export { agentChatApi } from './agent-chat-api'
export type { ChatTurnMessage } from './agent-chat-state'
export {
  buildDraftComparisonFromPreview,
  collectEditablePropsMap,
  computePropsSnapshotDiff,
  type EditorAgentCanvasSnapshot,
  type EditorAgentDiffEntry,
  type EditorAgentDraftComparison
} from './draft-comparison'
export {
  createWindowAgentAdapter,
  createWorkspaceAgentAdapter,
  parseAgentDropAttachment,
  resolveAgentDragKind,
  type EditorAgentAdapter,
  type EditorAgentAttachment,
  type EditorAgentMentionItem
} from './editor-agent-adapter'
export { useAgentChat } from './use-agent-chat'
