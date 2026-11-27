/** 占用空间的显示：1024 进制，GB 与 MB 保留一位小数。 */
const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const

export function formatBytes(bytes: number): string {
  let value = Math.max(0, bytes)
  let unit = 0
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024
    unit += 1
  }
  const digits = unit >= 2 ? 1 : 0
  return `${value.toFixed(digits)} ${UNITS[unit]}`
}
