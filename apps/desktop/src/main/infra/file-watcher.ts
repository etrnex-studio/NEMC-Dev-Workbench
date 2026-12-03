/** 按目录引用计数的防抖文件监听：支持多项目并行监控，自动忽略工作台自身写回。 */
import { watch, type FSWatcher } from 'node:fs'
import { join, resolve } from 'node:path'

export interface FileWatcherPort {
  watchDir(dir: string, onChange: (filePath: string) => void): () => void
  markSelfWrite(filePath: string): void
  dispose(): void
}

interface WatchEntry {
  readonly watcher: FSWatcher
  readonly listeners: Set<(file: string) => void>
}

interface WatcherState {
  readonly watchers: Map<string, WatchEntry>
  readonly selfWrites: Map<string, number>
  readonly timers: Map<string, ReturnType<typeof setTimeout>>
}

const DEBOUNCE_MS = 160
const SELF_WRITE_TTL_MS = 1200
const SELF_WRITE_SWEEP_THRESHOLD = 64

const normKey = (file: string): string => {
  const abs = resolve(file)
  return process.platform === 'win32' ? abs.toLowerCase() : abs
}

function sweepExpiredSelfWrites(state: WatcherState, now: number): void {
  if (state.selfWrites.size <= SELF_WRITE_SWEEP_THRESHOLD) return
  for (const [key, exp] of state.selfWrites) {
    if (now > exp) state.selfWrites.delete(key)
  }
}

function isSelfWrite(state: WatcherState, file: string): boolean {
  const key = normKey(file)
  const exp = state.selfWrites.get(key)
  if (!exp) return false
  if (Date.now() <= exp) return true
  state.selfWrites.delete(key)
  return false
}

function emitDebounced(state: WatcherState, dirKey: string, fullPath: string): void {
  const fileKey = normKey(fullPath)
  const prev = state.timers.get(fileKey)
  if (prev) clearTimeout(prev)
  state.timers.set(
    fileKey,
    setTimeout(() => {
      state.timers.delete(fileKey)
      if (isSelfWrite(state, fullPath)) return
      const entry = state.watchers.get(dirKey)
      if (!entry) return
      for (const fn of entry.listeners) fn(fullPath)
    }, DEBOUNCE_MS)
  )
}

function ensureWatchEntry(state: WatcherState, absDir: string, key: string): WatchEntry | null {
  const existing = state.watchers.get(key)
  if (existing) return existing
  try {
    const watcher = watch(absDir, { recursive: true }, (_event, name) => {
      if (name) emitDebounced(state, key, join(absDir, String(name)))
    })
    const created: WatchEntry = { watcher, listeners: new Set() }
    watcher.on('error', () => {
      try {
        watcher.close()
      } catch {
        // 监听目录被删除或重命名时关闭句柄可能再次抛出异常，忽略即可。
      }
      if (state.watchers.get(key) === created) state.watchers.delete(key)
    })
    state.watchers.set(key, created)
    return created
  } catch {
    // 目录不存在或当前系统不支持递归监听时回退为无监听。
    return null
  }
}

export function createFileWatcher(): FileWatcherPort {
  const state: WatcherState = {
    watchers: new Map(),
    selfWrites: new Map(),
    timers: new Map()
  }
  return {
    watchDir(dir, onChange) {
      const absDir = resolve(dir)
      const key = normKey(absDir)
      const entry = ensureWatchEntry(state, absDir, key)
      if (!entry) return () => undefined
      entry.listeners.add(onChange)
      return () => {
        const cur = state.watchers.get(key)
        if (!cur) return
        cur.listeners.delete(onChange)
        if (cur.listeners.size === 0) {
          cur.watcher.close()
          state.watchers.delete(key)
        }
      }
    },
    markSelfWrite(filePath) {
      const now = Date.now()
      state.selfWrites.set(normKey(filePath), now + SELF_WRITE_TTL_MS)
      sweepExpiredSelfWrites(state, now)
    },
    dispose() {
      for (const t of state.timers.values()) clearTimeout(t)
      state.timers.clear()
      for (const entry of state.watchers.values()) entry.watcher.close()
      state.watchers.clear()
      state.selfWrites.clear()
    }
  }
}
