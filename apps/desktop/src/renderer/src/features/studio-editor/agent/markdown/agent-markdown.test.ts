/** Agent Markdown 安全渲染与 ACP 跳转链接解析单测。 */
import { describe, expect, it } from 'vitest'
import {
  extractFileRefFromToolTitle,
  isNodePathLiteral,
  parseFileReference,
  renderAgentMarkdown
} from './agent-markdown'

describe('agent-markdown', () => {
  it('parses file:/// URIs with encoded spaces, line ranges, and leading drive slash', () => {
    expect(
      parseFileReference('file:///D:/Demo%20Workspace/projects/demo_mod/ui/demo_panel.json#L12-L24')
    ).toEqual({
      path: 'D:/Demo Workspace/projects/demo_mod/ui/demo_panel.json',
      line: 12
    })

    expect(extractFileRefFromToolTitle('File /D:/Demo Workspace/ui/hud.json')).toEqual({
      path: 'D:/Demo Workspace/ui/hud.json'
    })
  })

  it('detects JSON UI node paths without false-positiving file paths', () => {
    expect(isNodePathLiteral('/content')).toBe(true)
    expect(isNodePathLiteral('/main_panel/work_area/energy_bar_bg')).toBe(true)
    expect(isNodePathLiteral('/D:/project/ui/hud.json')).toBe(false)
    expect(isNodePathLiteral('/ui/hud.json')).toBe(false)
  })

  it('renders clickable file links, node chips, and strips XSS & javascript: links', () => {
    const html = renderAgentMarkdown(
      '查看 [demo_panel.json](file:///D:/My%20Proj/ui/demo_panel.json#L8)、节点 `/content`、[外链](https://example.com) 与 [坏链](javascript:alert(1)) <script>alert(1)</script>'
    )
    expect(html).toContain('data-file-path="D:/My Proj/ui/demo_panel.json"')
    expect(html).toContain('data-file-line="8"')
    expect(html).toContain('data-node-path="/content"')
    expect(html).toContain('data-ext-url="https://example.com"')
    expect(html).not.toContain('href="javascript:')
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
  })
})
