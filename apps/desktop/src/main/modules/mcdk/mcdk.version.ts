/** MCDK 的版本：v1.6.5 引入了自动化命令行（run --session 等），工作台依赖它。 */
export const MINIMUM_MCDK = '1.6.5'

/** `mcdk -v` 的输出（`1.6.5` 或 `v1.6.5`）→ `1.6.5`；不是版本号时为 null。 */
export function parseMcdkVersion(output: string): string | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)\b/.exec(output.trim())
  return match ? `${match[1]}.${match[2]}.${match[3]}` : null
}

/** 发布标签 `v1.6.5` → `1.6.5`；标签会用作目录名，必须整个是版本号。 */
export const versionOfTag = (tag: string): string | null =>
  /^v?\d+\.\d+\.\d+$/.test(tag) ? parseMcdkVersion(tag) : null
