/** studio-editor 会话子模块出口：会话注册表、状态渲染、草稿提案、源控件编辑与协同操作。 */
export {
  batchMutateSessionOp,
  createCheckpointOp,
  listCheckpointsOp,
  listSessionsOp,
  mutateSessionOp,
  reloadSessionOp,
  restoreCheckpointOp,
  saveHostSessionOp,
  screenshotSessionOp,
  stepHistoryOp
} from './sessions.agent-ops'
export { applyDraftOp, discardDraftOp, draftPreviewOp } from './sessions.draft'
export { computeVisualBounds, previewNodeOp } from './sessions.node-preview'
export { createSessionRegistry, normalizePathKey, type EditorSession } from './sessions.registry'
export {
  inspectSourceNodeOp,
  mutateSourceFileOp,
  saveDetachedDirtySources,
  saveSourceFileOp
} from './sessions.source'
export {
  broadcastAllWindows,
  buildWindowState,
  cleanupOrphanSessions,
  collectDirtyDocs,
  ensureProjectWatch,
  getCachedDevPackPath,
  getCachedProjectAssets,
  openSessionForFile,
  renderSessionView,
  type EditorRuntimeContext,
  type RenderQuery
} from './sessions.state'
