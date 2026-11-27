/** 路径探测：是否存在、是否目录、是否文件；读不到一律视为否，不抛异常。 */
import { access, stat } from 'node:fs/promises'

export const pathExists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false
  )

export const isDirectory = (path: string): Promise<boolean> =>
  stat(path).then(
    (s) => s.isDirectory(),
    () => false
  )

export const isFile = (path: string): Promise<boolean> =>
  stat(path).then(
    (s) => s.isFile(),
    () => false
  )
