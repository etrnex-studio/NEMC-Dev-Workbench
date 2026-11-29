import { createWriteStream, mkdirSync, type WriteStream } from 'node:fs'
import { join } from 'node:path'
import { redactText } from '@workbench/shared'

type Level = 'debug' | 'info' | 'warn' | 'error'

/** 主进程日志：所有输出先经过脱敏（docs/conventions/engineering.md §9）。scope 为模块名。 */
export interface Logger {
  debug(scope: string, message: string): void
  info(scope: string, message: string): void
  warn(scope: string, message: string): void
  error(scope: string, message: string): void
}

export interface LoggerOptions {
  dir: string
  /** 同时输出到控制台，开发模式使用。 */
  console: boolean
}

const today = (): string => new Date().toISOString().slice(0, 10)

/** 当天的日志文件名（按 UTC 日期分文件）；清理日志时保留它。 */
export const currentLogFile = (): string => `main-${today()}.log`

export interface ManagedLogger extends Logger {
  close(): void
}

export function createLogger({ dir, console: toConsole }: LoggerOptions): ManagedLogger {
  mkdirSync(dir, { recursive: true })
  let day = ''
  let stream: WriteStream | undefined

  const openStream = (): WriteStream => {
    const next = createWriteStream(join(dir, currentLogFile()), { flags: 'a' })
    next.on('error', () => {
      if (stream === next) stream = undefined
    })
    return next
  }

  const write = (level: Level, scope: string, message: string): void => {
    if (day !== today() || !stream) {
      stream?.end()
      day = today()
      stream = openStream()
    }
    const line = `${new Date().toISOString()} ${level.toUpperCase()} [${scope}] ${redactText(message)}`
    if (!stream.writableEnded && !stream.destroyed) stream.write(`${line}\n`)
    if (toConsole) process.stdout.write(`${line}\n`)
  }

  return {
    debug: (scope, message) => write('debug', scope, message),
    info: (scope, message) => write('info', scope, message),
    warn: (scope, message) => write('warn', scope, message),
    error: (scope, message) => write('error', scope, message),
    close: () => {
      stream?.end()
      stream = undefined
    }
  }
}
