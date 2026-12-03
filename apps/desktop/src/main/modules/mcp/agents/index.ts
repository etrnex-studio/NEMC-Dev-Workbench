/** 把本服务写进各 Agent 的用户级配置并管理本机 CLI 登记与版本探测。 */
export { genericConfig, type AgentDirs, type BridgeCommand } from './agents.catalog'
export { createAgentsService, type AgentsService } from './agents.service'
export { createCliProber, type CliProber } from './agents.cli-probe'
