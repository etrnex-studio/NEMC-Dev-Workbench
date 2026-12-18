/** 文本选择静态守卫：界面默认不可选，编辑控件与登记的内容区域显式放行。 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const globalCss = readFileSync(new URL('./global.css', import.meta.url), 'utf8')
const vueSources = import.meta.glob<string>(['../**/*.vue'], {
  query: '?raw',
  import: 'default',
  eager: true
})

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
  const source = Object.entries(vueSources).find(([path]) => path.endsWith(`/${suffix}`))?.[1]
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
      /\.n-alert--error\s+\.n-alert-body__content\s*\{[^}]*user-select:\s*text/s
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
    const violations = Object.entries(vueSources)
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
