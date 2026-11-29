import { describe, expect, it } from 'vitest'
import { renderChangelogMarkdown } from './changelog-markdown'

describe('renderChangelogMarkdown', () => {
  it('渲染常见 Markdown 结构且转义原始 HTML', () => {
    const html = renderChangelogMarkdown(
      '## 新功能\n\n- 支持 `Markdown` 与 **加粗**\n- <script>alert(1)</script>'
    )
    expect(html).toContain('<h2>新功能</h2>')
    expect(html).toContain('<code>Markdown</code>')
    expect(html).toContain('<strong>加粗</strong>')
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
  })

  it('只放行 https 链接，拦截不安全协议与外部图片', () => {
    const html = renderChangelogMarkdown(
      '[发布页](https://github.com/etrnex-studio/NEMC-Dev-Workbench) [明文](http://example.com) [危险](javascript:alert(1)) ![图](https://example.com/a.png)'
    )
    expect(html).toContain('<a href="https://github.com/etrnex-studio/NEMC-Dev-Workbench"')
    expect(html).not.toContain('href="http://')
    expect(html).not.toContain('href="javascript:')
    expect(html).not.toContain('<img')
    expect(html).toContain('图')
  })
})
