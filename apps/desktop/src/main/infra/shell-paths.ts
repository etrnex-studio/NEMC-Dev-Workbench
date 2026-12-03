import { fail, ok, type Result } from '@workbench/shared'
import { shell } from 'electron'

/** 用系统文件管理器打开目录；打开失败时只记录，不抛异常。 */
export async function openPath(path: string): Promise<void> {
  await shell.openPath(path)
}

/** 在系统文件管理器中定位并选中指定文件。 */
export function revealPath(path: string): void {
  shell.showItemInFolder(path)
}

/** 移到系统回收站（不直接删除），用户可以从回收站恢复；文件被占用或系统操作取消时返回失败。 */
export async function trashPath(path: string): Promise<Result<null>> {
  try {
    await shell.trashItem(path)
    return ok(null)
  } catch {
    return fail('invalid', '无法移到回收站：文件可能正被其他程序占用，请关闭后再试', {
      code: 'trash_failed'
    })
  }
}
