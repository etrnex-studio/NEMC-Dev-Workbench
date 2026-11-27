/** `git version 2.47.1.windows.2` → `2.47.1`；不是 Git 的输出时为 null。 */
export function parseGitVersion(output: string): string | null {
  const match = /^git version (\d+)\.(\d+)(?:\.(\d+))?/m.exec(output.trim())
  return match ? `${match[1]}.${match[2]}.${match[3] ?? '0'}` : null
}
