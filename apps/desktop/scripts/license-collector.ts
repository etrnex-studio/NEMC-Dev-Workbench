/**
 * 构建插件：收集实际打进产物的第三方包许可，生成 third-party-licenses.json，许可不在白名单内时让构建失败。
 * 只在 build 时运行，规则见 docs/conventions/engineering.md §12。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import type { Plugin } from 'vite'
import { isLicenseAllowed } from './license-policy'

interface PackageLicense {
  name: string
  version: string
  license: string
  repository?: string
  text?: string
}

export interface LicenseCollectorOptions {
  /** 额外计入、但不在模块图中的包（例如外置的 electron）。 */
  include?: readonly string[]
}

const LICENSE_FILE = /^(licen[cs]e|copying)(\.(md|txt))?$/i

function readJson(file: string): Record<string, unknown> | undefined {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
  } catch {
    return undefined
  }
}

/** 从模块路径向上找到带 name 与 version 的 package.json；不在 node_modules 中的模块（项目源码）返回 undefined。 */
function findPackageRoot(moduleId: string): string | undefined {
  const path = moduleId.replace(/^\0/, '').split('?')[0] ?? ''
  if (!path.replace(/\\/g, '/').includes('/node_modules/')) return undefined
  let dir = dirname(path)
  while (dir !== dirname(dir)) {
    const pkg = readJson(join(dir, 'package.json'))
    if (pkg && typeof pkg['name'] === 'string' && typeof pkg['version'] === 'string') return dir
    dir = dirname(dir)
  }
  return undefined
}

/** 把 package.json 中各种仓库写法规范为 https 链接；无法规范时丢弃，界面只打开 https。 */
function normalizeRepository(raw: unknown): string | undefined {
  const value = typeof raw === 'string' ? raw : (raw as { url?: unknown } | undefined)?.url
  if (typeof value !== 'string') return undefined
  const url = value
    .replace(/^github:/, 'https://github.com/')
    .replace(/^git\+/, '')
    .replace(/^git:\/\//, 'https://')
    .replace(/^ssh:\/\/git@/, 'https://')
    .replace(/\.git$/, '')
  if (/^[\w.-]+\/[\w.-]+$/.test(url)) return `https://github.com/${url}`
  return url.startsWith('https://') ? url : undefined
}

/** 包内没有许可文件的 MIT 包：按 package.json 声明的作者补出标准的 MIT 许可正文，并注明来源。 */
function mitText(author: unknown): string {
  const holder =
    typeof author === 'string'
      ? author
      : typeof (author as { name?: unknown } | undefined)?.name === 'string'
        ? String((author as { name: string }).name)
        : 'the package authors'
  return [
    '(The package ships no license file; this is the standard MIT License text for the license declared in its package.json.)',
    '',
    'MIT License',
    '',
    `Copyright (c) ${holder}`,
    '',
    'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:',
    '',
    'The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.',
    '',
    'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.'
  ].join('\n')
}

function describePackage(dir: string): PackageLicense | undefined {
  const pkg = readJson(join(dir, 'package.json'))
  if (!pkg || pkg['private'] === true) return undefined
  const rawLicense = pkg['license']
  const license =
    typeof rawLicense === 'string'
      ? rawLicense
      : typeof (rawLicense as { type?: unknown } | undefined)?.type === 'string'
        ? String((rawLicense as { type: string }).type)
        : 'UNKNOWN'
  const licenseFile = readdirSync(dir).find((f) => LICENSE_FILE.test(f))
  return {
    name: String(pkg['name']),
    version: String(pkg['version']),
    license,
    repository: normalizeRepository(pkg['repository']),
    text: licenseFile
      ? readFileSync(join(dir, licenseFile), 'utf8')
      : license === 'MIT'
        ? mitText(pkg['author'])
        : undefined
  }
}

export function licenseCollector(options: LicenseCollectorOptions = {}): Plugin {
  return {
    name: 'workbench:license-collector',
    apply: 'build',
    generateBundle(_output, bundle) {
      const roots = new Set<string>()
      for (const item of Object.values(bundle)) {
        if (item.type !== 'chunk') continue
        for (const id of item.moduleIds) {
          const root = findPackageRoot(id)
          if (root) roots.add(root)
        }
      }
      const require = createRequire(resolve('package.json'))
      for (const name of options.include ?? [])
        roots.add(dirname(require.resolve(`${name}/package.json`)))

      const entries = [...roots]
        .map(describePackage)
        .filter((entry): entry is PackageLicense => entry !== undefined)
        .sort((a, b) => a.name.localeCompare(b.name))
      const rejected = entries.filter((entry) => !isLicenseAllowed(entry.license))
      if (rejected.length) {
        this.error(
          `以下依赖的许可不在白名单内，需评审：${rejected.map((e) => `${e.name}@${e.version} (${e.license})`).join('，')}`
        )
      }
      this.emitFile({
        type: 'asset',
        fileName: 'third-party-licenses.json',
        source: JSON.stringify({ entries }, null, 2)
      })
    }
  }
}
