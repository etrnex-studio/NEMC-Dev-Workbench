/**
 * mcp 功能：MCP 服务页（开关与端口、最近的调用、写入 Agent 配置、工具与权限）。
 * 不负责：协议与工具的执行（主进程 mcp 模块）；调用确认弹窗在外壳里（AppShell），任何页面都能弹出。
 */
export { mcpRoutes } from './routes'
