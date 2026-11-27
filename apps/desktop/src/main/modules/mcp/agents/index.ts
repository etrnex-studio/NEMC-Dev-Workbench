/** 把本服务写进各 Agent 的用户级配置：支持的 Agent、配置文件的增删与状态。 */
export { genericConfig, type AgentDirs, type BridgeCommand } from './agents.catalog'
export { createAgentsService, type AgentsService } from './agents.service'
