/** 运行中的实例与日志：实例登记表、会话日志跟踪、日志文件与历史日志、应用重启后接回运行中的测试。 */
export { adoptRunning } from './logs.adopt'
export { openLogWriter } from './logs.files'
export { logRoutes } from './logs.ipc'
export { createRegistry, type LogSource, type Registry } from './logs.registry'
export { sourceId } from './logs.schema'
export { createLogService } from './logs.service'
