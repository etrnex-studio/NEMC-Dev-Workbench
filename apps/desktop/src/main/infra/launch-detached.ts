/**
 * 在工作线程里启动独立运行的程序（例如游戏客户端）：Windows 上创建进程是同步的，
 * 杀毒软件扫描大的可执行文件时会卡住所在线程，放在主线程会让整个工作台一段时间无响应。
 */
import { Worker } from 'node:worker_threads'
import type { DetachedLauncher } from './process-runner'

/** 工作线程中的代码：不经 shell、不继承输出、不随工作台退出，把启动与退出告诉主线程。 */
const WORKER_SOURCE = `
const { spawn } = require('node:child_process')
const { parentPort, workerData } = require('node:worker_threads')
const { file, args, cwd, verbatim } = workerData
const child = spawn(file, args, {
  cwd,
  detached: true,
  stdio: 'ignore',
  windowsHide: false,
  windowsVerbatimArguments: verbatim,
  shell: false
})
child.once('spawn', () => parentPort.postMessage({ type: 'spawn', pid: child.pid ?? null }))
child.once('error', () => parentPort.postMessage({ type: 'exit', code: null }))
child.once('exit', (code) => parentPort.postMessage({ type: 'exit', code }))
`

type WorkerMessage = { type: 'spawn'; pid: number | null } | { type: 'exit'; code: number | null }

/** exited 在程序退出时给出退出码；启动失败时 pid 为 null。 */
export const launchDetached: DetachedLauncher = (file, args, options) =>
  new Promise((resolve) => {
    let exit: (code: number | null) => void = () => {}
    const exited = new Promise<number | null>((done) => (exit = done))
    let started = false
    const worker = new Worker(WORKER_SOURCE, {
      eval: true,
      workerData: { file, args: [...args], cwd: options.cwd, verbatim: options.verbatim === true }
    })
    // 游戏在独立进程中运行，工作台退出时不必等这个线程
    worker.unref()
    worker.on('message', (message: WorkerMessage) => {
      if (message.type === 'spawn') {
        started = true
        return resolve({ pid: message.pid, exited })
      }
      exit(message.code)
      void worker.terminate()
      if (!started) resolve({ pid: null, exited })
    })
    worker.once('error', () => {
      exit(null)
      if (!started) resolve({ pid: null, exited })
    })
  })
