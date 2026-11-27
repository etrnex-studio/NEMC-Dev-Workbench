/** 项目内相对路径的规范化与安全检查。 */

const DRIVE = /^[A-Za-z]:/

/**
 * 统一为正斜杠并去掉空段与 `.` 段，项目根本身为 `.`。
 * 绝对路径、含 `..` 段或冒号（盘符、备用数据流）时返回 null。
 */
export function normalizeRelativePath(path: string): string | null {
  const unified = path.replace(/\\/g, '/')
  if (unified.startsWith('/') || DRIVE.test(unified) || unified.includes(':')) return null
  const segments = unified.split('/').filter((s) => s !== '' && s !== '.')
  if (segments.includes('..')) return null
  return segments.length ? segments.join('/') : '.'
}
