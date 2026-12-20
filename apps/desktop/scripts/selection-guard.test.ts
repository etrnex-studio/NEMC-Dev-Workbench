/** 文本选择静态守卫：默认桌面模式按语义与登记容器放行，并支持设置切换为自由选中模式。 */
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const indexHtml = readFileSync(new URL('../src/renderer/index.html', import.meta.url), 'utf8')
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

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

function extractStyleBlocks(source: string): string {
  return stripCssComments((source.match(/<style[\s\S]*?<\/style>/g) ?? []).join('\n'))
}

const vueSources = collectVueSources(rendererRoot)
const cleanGlobalCss = stripCssComments(globalCss)

const selectableComponents = [
  'components/base/InfoRow.vue',
  'components/base/LogTail.vue',
  'components/domain/AgreementDialog.vue',
  'components/domain/McpApprovalDialog.vue',
  'components/domain/rich/RichView.vue',
  'domains/listing/dialogs/FeedbackDialog.vue',
  'domains/listing/dialogs/TextDialog.vue',
  'features/devdocs/components/DocArticle.vue',
  'features/feedback/components/DetailSide.vue',
  'features/income/settlement/SettlementDetailDialog.vue',
  'features/listing/components/detail/DetailSection.vue',
  'features/listing/editor/components/resource/AgreementDialog.vue',
  'features/listing/editor/components/shell/EditorHeader.vue',
  'features/listing/views/ListingDetailView.vue',
  'features/logs/components/CodeConsole.vue',
  'features/logs/components/JsonUiPanel.vue',
  'features/logs/components/LogView.vue',
  'features/marketing/promotion/InfoDialogs.vue',
  'features/mcp/components/McpAgentCard.vue',
  'features/messages/components/DevFeedbackForm.vue',
  'features/messages/components/RichTextBlock.vue',
  'features/projects/components/PackList.vue',
  'features/projects/components/detail/DetailMeta.vue',
  'features/projects/components/detail/review/ReviewFindingRow.vue',
  'features/projects/components/inspector/InspectorRepo.vue',
  'features/settings/components/LicenseTextModal.vue',
  'features/settings/components/PythonEnvCard.vue',
  'features/studio-editor/agent/components/AgentChatTurnCard.vue',
  'features/studio-editor/agent/components/AgentDiffBlock.vue',
  'features/studio-editor/agent/components/AgentPermissionCard.vue',
  'features/studio-editor/agent/components/AgentProcessAccordion.vue',
  'features/studio-editor/agent/markdown/AgentMarkdownBody.vue',
  'features/studio-editor/agent/modals/AgentMockupInfoSidebar.vue',
  'features/studio-editor/components/StudioDiagnosticsList.vue',
  'features/studio-editor/editors/jsonui/inspector/JsonUiInspector.vue',
  'features/studio-editor/editors/jsonui/inspector/sections/JsonUiInspectorReadOnly.vue',
  'features/studio-editor/editors/model-anim/state-machine/ControllerTransitionLog.vue',
  'features/studio-editor/editors/model-anim/timeline/effects/CombatExportDialog.vue',
  'layouts/ChangelogNotes.vue'
]

const dragGuardComponents = [
  'features/studio-editor/components/EditorTabStrip.vue',
  'features/studio-editor/dock/DockSplitter.vue',
  'features/studio-editor/editors/jsonui/canvas/JsonUiCanvas.vue',
  'features/studio-editor/editors/model-anim/components/texture/ModelTextureUvPanel.vue',
  'features/studio-editor/editors/model-anim/texture-inspector/TextureInspectorView.vue',
  'features/studio-editor/editors/model-anim/timeline/effects/EffectTrackRow.vue',
  'features/studio-editor/editors/model-anim/timeline/graph/GraphEditorCanvas.vue'
]

function sourceOf(suffix: string): string {
  const source = vueSources.get(suffix)
  if (source === undefined) throw new Error(`找不到组件源码：${suffix}`)
  return source
}

describe('文本选择静态守卫', () => {
  it('入口 HTML 与全局样式声明桌面默认/自由双模式及语义放行基线', () => {
    expect(indexHtml).toMatch(/<html[^>]*data-ui-selection="desktop"/)
    expect(cleanGlobalCss).toMatch(
      /html:not\(\[data-ui-selection=['"]free['"]\]\)[^{}]*body\s*\{[^}]*user-select:\s*none/
    )
    expect(cleanGlobalCss).toMatch(
      /html\[data-ui-selection=['"]free['"]\][^{}]*body\s*\{[^}]*user-select:\s*text/
    )
    expect(cleanGlobalCss).toMatch(
      /input\s*,[^{}]*textarea\s*,[^{}]*\[contenteditable\][^{}]*\.ql-editor\s*\{[^}]*user-select:\s*text/
    )
    expect(cleanGlobalCss).toMatch(/pre\s*,\s*code\s*\{[^}]*user-select:\s*text/)
    expect(cleanGlobalCss).toMatch(
      /\.nw-selectable\s*,[^{}]*\.n-descriptions-table-content\s*,[^{}]*\.n-data-table-td\s*,[^{}]*\.n-alert-body__title\s*,[^{}]*\.n-alert-body__content\s*,[^{}]*\.n-message__content\s*,[^{}]*\.n-notification-main__header\s*,[^{}]*\.n-notification-main__description\s*,[^{}]*\.n-notification-main__content\s*,[^{}]*\.n-dialog__content\s*\{[^}]*user-select:\s*text/
    )
    expect(cleanGlobalCss).toMatch(
      /html:not\(\[data-ui-selection=['"]free['"]\]\)\s+\.n-descriptions-table-content__label[^{}]*\.n-tag\s*\{[^}]*user-select:\s*none/
    )
    expect(cleanGlobalCss).toMatch(
      /:is\(button,\s*\.n-button\)[^{}]*:is\(button,\s*\.n-button\)\s+:is\(pre,\s*code\)[^{}]*\.n-tabs-tab[^{}]*\.n-base-selection[^{}]*\.n-data-table-td--selection[^{}]*\.n-data-table-td--expand\s*\{[^}]*user-select:\s*none/
    )
    expect(cleanGlobalCss).not.toMatch(/\*\s*\{[^}]*user-select:\s*none/)
  })

  it('登记的内容区域使用 nw-selectable 显式放行', () => {
    const missing = selectableComponents.filter(
      (suffix) => !sourceOf(suffix).includes('nw-selectable')
    )
    expect(missing).toEqual([])
  })

  it('所有使用 v-html 渲染正文内容的组件必须显式放行 nw-selectable', () => {
    const violations = [...vueSources.entries()]
      .filter(([, source]) => /\bv-html\b/.test(source) && !source.includes('nw-selectable'))
      .map(([path]) => path)
    expect(violations).toEqual([])
  })

  it('组件样式块不私自覆盖可选中规则', () => {
    const violations = [...vueSources.entries()]
      .filter(([, source]) =>
        /(?:-webkit-)?user-select:\s*(?:text|all|auto|contain)\b/.test(extractStyleBlocks(source))
      )
      .map(([path]) => path)
    expect(violations).toEqual([])
  })

  it('拖拽画布、标签栏、跑马灯副本、代码块头与 LogTail 容器符合细粒度边界', () => {
    expect(
      extractStyleBlocks(sourceOf('features/studio-editor/agent/AgentChatPanel.vue'))
    ).not.toMatch(/user-select:\s*text/)
    expect(
      extractStyleBlocks(sourceOf('features/studio-editor/agent/markdown/AgentMarkdownBody.vue'))
    ).toMatch(/\.amd-code__head\)\s*\{[^}]*user-select:\s*none/)
    expect(extractStyleBlocks(sourceOf('components/base/MarqueeText.vue'))).toMatch(
      /\.marquee__copy\[aria-hidden=['"]true['"]\]\s*\{[^}]*user-select:\s*none/
    )
    expect(sourceOf('components/base/LogTail.vue')).toMatch(
      /<div[^>]*class="log-tail__body"[^>]*'nw-selectable'[^>]*>/
    )
    const missingDragGuards = dragGuardComponents.filter(
      (suffix) => !/user-select:\s*none/.test(extractStyleBlocks(sourceOf(suffix)))
    )
    expect(missingDragGuards).toEqual([])
  })
})
