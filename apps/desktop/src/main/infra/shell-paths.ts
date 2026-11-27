import { shell } from 'electron'

/** 用系统文件管理器打开目录；打开失败时只记录，不抛异常。 */
export async function openPath(path: string): Promise<void> {
  await shell.openPath(path)
}

/** 移到系统回收站（不直接删除），用户可以从回收站恢复。 */
export async function trashPath(path: string): Promise<void> {
  await shell.trashItem(path)
}
