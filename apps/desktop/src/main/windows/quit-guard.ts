/**
 * 退出应用前检查运行中的开发测试：主窗口可用时推送事件由应用内弹窗确认；
 * 主窗口已销毁或页面不可用时退回系统对话框兜底，确保不会无法退出。
 */
import { app, dialog, type BrowserWindow, type Event } from 'electron'
import type { QuitAction } from '../../shared/dto/app'
import type { Logger } from '../infra/logger'
import type { Publish } from '../ipc/events'

interface QuitGuardDeps {
  readonly runningCount: () => number
  readonly stopAll: () => Promise<unknown>
  readonly locale: () => Promise<string>
  readonly mainWindow: () => BrowserWindow | null
  readonly focusMain: () => void
  readonly publish: Publish
  readonly logger: Logger
}

interface QuitTexts {
  readonly title: string
  readonly message: string
  readonly detail: string
  readonly buttons: [string, string, string]
}

function quitTexts(locale: string, count: number): QuitTexts {
  if (locale === 'en-US') {
    return {
      title: 'Dev tests are still running',
      message: `${count} dev test(s) are currently running.`,
      detail:
        'You can stop all running tests before quitting, or quit directly and leave the game running (the workbench will re-attach next time).',
      buttons: ['Stop tests and quit', 'Quit anyway', 'Cancel']
    }
  }
  return {
    title: '仍有开发测试在运行',
    message: `当前有 ${count} 个开发测试正在运行。`,
    detail:
      '可以先停止测试再退出，也可以直接退出（游戏进程会继续运行，下次打开工作台时会自动接回）。',
    buttons: ['停止测试并退出', '直接退出', '取消']
  }
}

function canRenderInWindow(win: BrowserWindow | null): boolean {
  if (!win || win.isDestroyed()) return false
  const wc = win.webContents
  return !wc.isDestroyed() && !wc.isLoading() && !wc.isCrashed()
}

async function askNative(deps: QuitGuardDeps, count: number): Promise<QuitAction> {
  const texts = quitTexts(await deps.locale(), count)
  const parent = deps.mainWindow()
  const options = {
    type: 'warning' as const,
    title: texts.title,
    message: texts.message,
    detail: texts.detail,
    buttons: texts.buttons,
    defaultId: 2,
    cancelId: 2,
    noLink: true
  }
  const { response } =
    parent && !parent.isDestroyed()
      ? await dialog.showMessageBox(parent, options)
      : await dialog.showMessageBox(options)
  if (response === 0) return 'stop-and-quit'
  if (response === 1) return 'quit'
  return 'cancel'
}

/** 拦截主窗口关闭与退出事件；用户确认后放行，避免重复弹窗。 */
export function createQuitGuard(deps: QuitGuardDeps) {
  let bypassing = false
  let deciding = false
  let nativePrompting = false

  async function decide(action: QuitAction): Promise<void> {
    if (action === 'cancel' || deciding) return
    deciding = true
    try {
      if (action === 'stop-and-quit') {
        await deps.stopAll().catch((error: unknown) => {
          deps.logger.warn('testing', `退出前停止测试失败：${String(error)}`)
        })
      }
      bypassing = true
      app.quit()
    } finally {
      deciding = false
    }
  }

  async function fallbackNative(): Promise<void> {
    nativePrompting = true
    try {
      const count = deps.runningCount()
      if (count <= 0) {
        bypassing = true
        app.quit()
        return
      }
      const action = await askNative(deps, count)
      await decide(action)
    } finally {
      nativePrompting = false
    }
  }

  function guard(event: Event): void {
    const count = deps.runningCount()
    if (bypassing || count <= 0) return
    event.preventDefault()
    if (deciding || nativePrompting) return
    if (canRenderInWindow(deps.mainWindow())) {
      deps.focusMain()
      deps.publish('app:quit-confirm', { runningCount: count })
      return
    }
    void fallbackNative()
  }

  return {
    attachWindow: (window: BrowserWindow) => window.on('close', guard),
    attachApp: () => app.on('before-quit', guard),
    decide
  }
}
