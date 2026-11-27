/** 用 VS Code 打开目录，或打开目录并跳到某个文件的某一行：直接运行找到的 Code.exe 并传参数（查找结果由定位器缓存）。 */
import { fail, ok, type Result } from '@workbench/shared'
import { findExecutable, hostInfo } from './executables'
import { launchDetached } from './launch-detached'
import { createVsCodeLocator } from './vscode-locator'

export interface VsCodeLauncher {
  find(): Promise<string | null>
  open(dir: string): Promise<Result<null>>
  goto(dir: string, file: string, line: number): Promise<Result<null>>
}

export function createVsCodeLauncher(): VsCodeLauncher {
  const find = createVsCodeLocator(findExecutable, hostInfo())
  const run = async (dir: string, extra: readonly string[]): Promise<Result<null>> => {
    const exe = await find()
    if (!exe) return fail('invalid', '没有找到 VS Code', { code: 'editor_missing' })
    const started = await launchDetached(exe, [dir, ...extra], { cwd: dir })
    return started.pid === null
      ? fail('internal', '无法启动 VS Code', { code: 'editor_launch_failed' })
      : ok(null)
  }
  return {
    find,
    open: (dir) => run(dir, []),
    goto: (dir, file, line) => run(dir, ['-g', `${file}:${line}`])
  }
}
