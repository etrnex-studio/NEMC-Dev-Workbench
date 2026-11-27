/**
 * 随应用分发的第三方依赖许可白名单（docs/conventions/engineering.md §12）。
 * 构建时由 license-collector 检查；不在白名单内的许可会让构建失败，需评审后再决定。
 */
const ALLOWED_LICENSES = [
  'MIT',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'Apache-2.0',
  '0BSD',
  'Unlicense',
  'CC0-1.0',
  'BlueOak-1.0.0',
  'Zlib',
  'MPL-2.0'
] as const

/**
 * 判断 SPDX 表达式是否被允许：OR 任一分支允许即可，AND 要求所有部分都允许。
 * 只处理一层括号，足以覆盖 npm 包常见的写法。
 */
export function isLicenseAllowed(
  expression: string,
  allowed: readonly string[] = ALLOWED_LICENSES
): boolean {
  const clean = expression.replace(/[()]/g, ' ').trim()
  if (!clean) return false
  return clean
    .split(/\s+OR\s+/i)
    .some((alternative) =>
      alternative.split(/\s+AND\s+/i).every((id) => allowed.includes(id.trim()))
    )
}
