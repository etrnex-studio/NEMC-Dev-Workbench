/** 文本选择静态守卫：界面默认不可选，编辑控件与登记的内容区域显式放行。 */
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const globalCss = readFileSync(
  new URL('../src/renderer/src/theme/global.css', import.meta.url),
  'utf8'
)
const rendererRoot = fileURLToPath(new URL('../src/renderer/src', import.meta.url))

function collectVueSources(
  root: string,
  dir = root,
  sources = new Map<string, string>()
): Map<string, string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name)
    if (entry.isDirectory()) collectVueSources(root, fullPath, sources)
    else if (entry.isFile() && entry.name.endsWith('.vue')) {
      sources.set(relative(root, fullPath).replaceAll('\\', '/'), readFileSync(fullPath, 'utf8'))
    }
  }
  return sources
}

const vueSources = collectVueSources(rendererRoot)

const selectableComponents = [
  'components/base/LogTail.vue',
  'components/domain/AgreementDialog.vue',
  'components/domain/McpApprovalDialog.vue',
  'components/domain/rich/RichView.vue',
  'features/devdocs/components/DocArticle.vue',
  'features/logs/components/CodeConsole.vue',
  'features/logs/components/JsonUiPanel.vue',
  'features/logs/components/LogView.vue',
  'features/marketing/promotion/InfoDialogs.vue',
  'features/settings/components/LicenseTextModal.vue',
  'features/settings/components/PythonEnvCard.vue',
  'features/studio-editor/agent/components/AgentChatTurnCard.vue',
  'features/studio-editor/agent/components/AgentDiffBlock.vue',
  'features/studio-editor/agent/components/AgentPermissionCard.vue',
  'features/studio-editor/agent/components/AgentProcessAccordion.vue',
  'features/studio-editor/agent/markdown/AgentMarkdownBody.vue',
  'layouts/ChangelogNotes.vue'
]

function sourceOf(suffix: string): string {
  const source = vueSources.get(suffix)
  if (source === undefined) throw new Error(`找不到组件源码：${suffix}`)
  return source
}

describe('文本选择静态守卫', () => {
  it('全局样式默认禁用界面文本选中并放行编辑控件', () => {
    expect(globalCss).toMatch(/html\s*,\s*body\s*\{[^}]*user-select:\s*none/s)
    expect(globalCss).toMatch(
      /input\s*,[\s\S]*?textarea\s*,[\s\S]*?\[contenteditable\][\s\S]*?\.ql-editor\s*\{[^}]*user-select:\s*text/s
    )
    expect(globalCss).toMatch(/\.nw-selectable\s*\{[^}]*user-select:\s*text/s)
    expect(globalCss).toMatch(
      /\.nw-selectable\s+:is\(button,\s*\.n-button\)\s*\{[^}]*user-select:\s*none/s
    )
    expect(globalCss).toMatch(/\.n-alert-body__content\s*\{[^}]*user-select:\s*text/s)
    expect(globalCss).toMatch(
      /\.n-alert-body__content\s+:is\(button,\s*\.n-button\)\s*\{[^}]*user-select:\s*none/s
    )
    expect(globalCss).not.toMatch(/\*\s*\{[^}]*user-select:\s*none/s)
  })

  it('登记的内容区域使用 nw-selectable 显式放行', () => {
    const missing = selectableComponents.filter(
      (suffix) => !sourceOf(suffix).includes('nw-selectable')
    )
    expect(missing).toEqual([])
  })

  it('组件样式不直接覆盖可选中规则', () => {
    const violations = [...vueSources.entries()]
      .filter(([, source]) => /user-select:\s*text/.test(source))
      .map(([path]) => path)
    expect(violations).toEqual([])
  })

  it('Agent 消息列表不整块放开文本选择', () => {
    expect(sourceOf('features/studio-editor/agent/AgentChatPanel.vue')).not.toMatch(
      /user-select:\s*text/
    )
  })
})
