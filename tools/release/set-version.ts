/**
 * 统一版本号：根目录与各工作区包（apps/*、packages/*）的 package.json 使用同一个版本，
 * 应用运行时的版本取自 apps/desktop/package.json。发布流程见 docs/dev/release.md。
 *
 *   node tools/release/set-version.ts 1.2.3   写入全部 package.json
 *   node tools/release/set-version.ts --check 检查各处版本一致（pnpm check 的一步）
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?$/
const WORKSPACES = ['apps', 'packages']

function manifests(): string[] {
  const nested = WORKSPACES.flatMap((dir) =>
    readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => `${dir}/${d.name}/package.json`)
      .filter((file) => existsSync(file))
  )
  return ['package.json', ...nested]
}

const versionOf = (file: string): string =>
  String((JSON.parse(readFileSync(file, 'utf8')) as { version?: unknown }).version ?? '')

/** 只替换 version 字段的值，保留文件其余部分的格式。 */
function writeVersion(file: string, version: string): boolean {
  const text = readFileSync(file, 'utf8')
  const next = text.replace(/^(\s*"version":\s*)"[^"]*"/m, `$1"${version}"`)
  if (next === text) return false
  writeFileSync(file, next)
  return true
}

const arg = process.argv[2] ?? ''
const files = manifests()

if (arg === '--check') {
  const versions = new Map(files.map((f) => [f, versionOf(f)]))
  const distinct = new Set(versions.values())
  if (distinct.size === 1 && SEMVER.test([...distinct][0] ?? '')) {
    console.log(`版本一致：${[...distinct][0]}（${files.length} 个 package.json）`)
  } else {
    versions.forEach((v, f) => console.log(`${f}  ${v || '（缺少 version）'}`))
    console.log('\n各 package.json 的版本不一致，用 node tools/release/set-version.ts <版本> 统一')
    process.exitCode = 1
  }
} else if (SEMVER.test(arg)) {
  const changed = files.filter((f) => writeVersion(f, arg))
  console.log(changed.length ? `已写入 ${arg}：\n${changed.join('\n')}` : `版本已是 ${arg}`)
} else {
  console.log('用法：node tools/release/set-version.ts <版本，例如 1.2.3 或 1.2.3-beta.1> | --check')
  process.exitCode = 1
}
