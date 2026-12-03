/** 编辑器 Agent 协同侧栏模块出口：导出面板组件与跨编辑域适配器契约。 */
export { default as AgentChatPanel } from './AgentChatPanel.vue'
export {
  createWindowAgentAdapter,
  createWorkspaceAgentAdapter,
  type EditorAgentAdapter,
  type EditorAgentAttachment
} from './session'
