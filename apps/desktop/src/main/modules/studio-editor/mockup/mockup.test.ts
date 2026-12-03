/** mockup 安全隔离与编译管线单元测试：覆盖外链拦截、XSS 净化、CSS 逃逸阻断、标签颜色与 <mc-control> 合成。 */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createJsonUiEngineHost } from '@etrnex-studio/jsonui-engine'
import { isOk, ok } from '@workbench/shared'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FileWatcherPort } from '../../../infra/file-watcher'
import type { EditorWindowsPort } from '../../../windows/editor-windows'
import { encodeRgbaToPng } from '../assets'
import { createStudioEditorService } from '../studio-editor.service'
import { formatLabelColor } from './mockup.controls'
import { MOCKUP_CSP, sanitizeMockupCss, sanitizeMockupHtml } from './mockup.sanitize'

const dirs: string[] = []

function makeMockupProject() {
  const dir = mkdtempSync(join(tmpdir(), 'nw-mockup-'))
  dirs.push(dir)
  const rp = join(dir, 'resource_pack')
  mkdirSync(join(rp, 'ui'), { recursive: true })
  mkdirSync(join(rp, 'textures', 'ui'), { recursive: true })

  const png = encodeRgbaToPng(new Uint8Array(2 * 2 * 4).fill(200), 2, 2)
  writeFileSync(join(rp, 'textures', 'ui', 'panel_bg.png'), png)
  writeFileSync(join(dir, 'outside_secret.png'), png)

  const uiFile = join(rp, 'ui', 'demo_hud.json')
  writeFileSync(
    uiFile,
    JSON.stringify(
      {
        namespace: 'demo_hud',
        main_panel: {
          type: 'panel',
          size: [160, 80],
          controls: [
            {
              title_label: {
                type: 'label',
                text: 'Demo Title',
                size: [120, 20]
              }
            }
          ]
        }
      },
      null,
      2
    )
  )
  return { id: 'proj_mockup', name: 'MockupDemo', dir, rp, uiFile }
}

function makeService(proj: ReturnType<typeof makeMockupProject>) {
  const host = createJsonUiEngineHost()
  const sent: { readonly windowId: string; readonly channel: string; readonly payload: unknown }[] =
    []
  const windows: EditorWindowsPort = {
    open: () => undefined,
    focus: () => true,
    close: () => undefined,
    send: (windowId, channel, payload) => {
      sent.push({ windowId, channel, payload })
    },
    onClosed: () => () => undefined,
    setDirtyChecker: () => undefined,
    closeAll: () => undefined
  }
  const watcher: FileWatcherPort = {
    watchDir: () => () => undefined,
    markSelfWrite: () => undefined,
    dispose: () => undefined
  }
  const service = createStudioEditorService({
    windows,
    worker: {
      renderScene: async (opts) => host.renderScene(opts),
      invalidatePack: async (root) => host.invalidatePack(root),
      dispose: () => undefined
    },
    watcher,
    projectOf: async () =>
      ok({
        id: proj.id,
        name: proj.name,
        dir: proj.dir,
        packs: [{ kind: 'resource' as const, path: proj.rp, name: 'RP' }]
      }),
    currentDevPackPath: async () => null,
    openPath: async () => undefined,
    revealPath: () => undefined,
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }
  })
  return { service, sent }
}

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true })
})

describe('studio-editor HTML Design Mockup sandbox compiler', () => {
  it('formats 0..255 SceneLabelDraw RGBA colors accurately without double-scaling', () => {
    expect(formatLabelColor([255, 128, 0, 255])).toBe('rgba(255,128,0,1.00)')
    expect(formatLabelColor([64, 64, 64, 128])).toBe('rgba(64,64,64,0.50)')
    expect(formatLabelColor([-10, 300, 0, 0])).toBe('rgba(0,255,0,0.00)')
  })

  it('neutralizes </style> breakouts, CSS escapes, image-set, slash-separated attrs, and nested tags', async () => {
    const warnings: { readonly code: string; readonly detail: string }[] = []
    const noPack = async () => null

    const cleanCss = await sanitizeMockupCss(
      `/* @import */ </style><script>alert(1)</script> @\\69mport "https://evil.test/x.css"; .a { background: u\\72l("https://evil.test/a.png"); border-image: image-set("https://evil.test/b.png" 1x); }`,
      noPack,
      warnings as never
    )
    expect(cleanCss).not.toContain('</style')
    expect(cleanCss).not.toContain('<')
    expect(cleanCss).not.toContain('evil.test')

    const cleanHtml = await sanitizeMockupHtml(
      `<sc<meta>ript>alert(1)</sc<link>ript><img/src="https://evil.test/a.png"/onerror="alert(2)" /><div/style="background:url('https://evil.test/c.png')">hi</div><style>body{color:red}`,
      noPack,
      warnings as never
    )
    expect(cleanHtml).not.toMatch(/<script/i)
    expect(cleanHtml).not.toMatch(/onerror/i)
    expect(cleanHtml).not.toContain('evil.test')
    expect(cleanHtml).not.toMatch(/<style/i)
  })

  it('blocks scripts, event handlers, external URLs, @import, and path traversal', async () => {
    const proj = makeMockupProject()
    const { service } = makeService(proj)
    const opened = await service.openProject({ projectId: proj.id })
    expect(isOk(opened)).toBe(true)
    if (!isOk(opened)) return
    const tabId = opened.value.tabId!

    const res = await service.mockupUpsert({
      tabId,
      variantId: 'sec',
      title: 'Security Test',
      html: `
        <script>alert(1)</script>
        <iframe src="https://evil.example/a"></iframe>
        <img src="https://cdn.example.com/a.png" onerror="alert(2)" />
        <img src="//cdn.example.com/b.png" />
        <img src="file:///C:/Windows/win.ini" />
        <img src="data:image/svg+xml;base64,PHN2Zy8+" />
        <img src="pack://../../outside_secret.png" />
        <img src="pack://C:/Windows/win.ini" />
        <a href="javascript:alert(3)">click</a>
        <div style="background-image:url('https://evil.example/bg.png'); width: expression(alert(4))">ok</div>
      `,
      css: `@import url("https://fonts.googleapis.com/css2?family=Inter"); .x { background: url("https://evil.example/c.png"); }`
    })
    expect(isOk(res)).toBe(true)
    if (!isOk(res)) return

    const html = res.value.compiledHtml
    expect(html).toContain(MOCKUP_CSP)
    expect(html).not.toMatch(/<script/i)
    expect(html).not.toMatch(/<iframe/i)
    expect(html).not.toMatch(/onerror=/i)
    expect(html).not.toContain('cdn.example.com')
    expect(html).not.toContain('evil.example')
    expect(html).not.toContain('googleapis.com')
    expect(html).not.toContain('file:///')
    expect(html).not.toContain('javascript:')
    expect(html).not.toContain('data:image/svg+xml')
    expect(html).not.toContain('outside_secret')
    expect(html).not.toContain('expression(')

    const codes = new Set(res.value.warnings.map((w) => w.code))
    expect(codes.has('sanitized_tag')).toBe(true)
    expect(codes.has('blocked_external_url')).toBe(true)
  })

  it('inlines pack:// textures, renders <mc-control>, degrades missing refs, and lists design assets', async () => {
    const proj = makeMockupProject()
    const { service, sent } = makeService(proj)
    const opened = await service.openProject({ projectId: proj.id })
    expect(isOk(opened)).toBe(true)
    if (!isOk(opened)) return
    const tabId = opened.value.tabId!

    const assets = await service.designAssets({ tabId })
    expect(isOk(assets)).toBe(true)
    if (isOk(assets)) {
      expect(assets.value.textures).toContain('pack://textures/ui/panel_bg')
      expect(assets.value.controls).toContain('demo_hud.main_panel')
    }

    const compiled = await service.mockupUpsert({
      tabId,
      variantId: 'v1',
      title: 'Sci-Fi Panel',
      width: 480,
      height: 270,
      notes: 'Deep dark theme with crisp borders',
      html: `
        <div class="box">
          <img src="pack://textures/ui/panel_bg" />
          <mc-control ref="demo_hud.main_panel" width="160" height="80" />
          <mc-control ref="nonexistent.control_xyz" width="80" height="24" />
        </div>
      `,
      css: `.box { background-image: url("pack://textures/ui/panel_bg"); }`
    })
    expect(isOk(compiled)).toBe(true)
    if (!isOk(compiled)) return

    expect(compiled.value.packAssets).toContain('pack://textures/ui/panel_bg')
    expect(compiled.value.compiledHtml).toContain('data:image/png;base64,')
    expect(compiled.value.compiledHtml).not.toContain(proj.rp)
    expect(compiled.value.controls).toHaveLength(2)
    expect(compiled.value.controls[0]).toMatchObject({ ref: 'demo_hud.main_panel', ok: true })
    expect(compiled.value.controls[1]).toMatchObject({ ref: 'nonexistent.control_xyz', ok: false })
    expect(compiled.value.warnings.some((w) => w.code === 'missing_control_ref')).toBe(true)
    expect(sent.some((e) => e.channel === 'studio-editor:mockup-changed')).toBe(true)

    const list = await service.mockupList(tabId)
    expect(isOk(list) && list.value).toHaveLength(1)
    const fetched = await service.mockupGet({ tabId, mockupId: compiled.value.id })
    expect(isOk(fetched) && fetched.value.title).toBe('Sci-Fi Panel')
    const del = await service.mockupDelete({ tabId, mockupId: compiled.value.id })
    expect(isOk(del) && del.value.deleted).toBe(true)
  })

  it('renders <mc-control node="/..."> at full viewport, keeps label overlays, and captures preview PNG', async () => {
    const proj = makeMockupProject()
    const host = createJsonUiEngineHost()
    const renderSizes: {
      readonly width: number | undefined
      readonly height: number | undefined
    }[] = []
    const service = createStudioEditorService({
      windows: {
        open: () => undefined,
        focus: () => true,
        close: () => undefined,
        send: () => undefined,
        onClosed: () => () => undefined,
        setDirtyChecker: () => undefined,
        closeAll: () => undefined
      },
      worker: {
        renderScene: async (opts) => {
          renderSizes.push({ width: opts.width, height: opts.height })
          return host.renderScene(opts)
        },
        invalidatePack: async (root) => host.invalidatePack(root),
        dispose: () => undefined
      },
      watcher: {
        watchDir: () => () => undefined,
        markSelfWrite: () => undefined,
        dispose: () => undefined
      },
      projectOf: async () =>
        ok({
          id: proj.id,
          name: proj.name,
          dir: proj.dir,
          packs: [{ kind: 'resource' as const, path: proj.rp, name: 'RP' }]
        }),
      currentDevPackPath: async () => null,
      openPath: async () => undefined,
      revealPath: () => undefined,
      captureHtmlPreview: async () => 'iVBORw0KGgoAAAANSUhEUg==',
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }
    })
    const opened = await service.openProject({ projectId: proj.id })
    expect(isOk(opened)).toBe(true)
    if (!isOk(opened)) return
    const tabId = opened.value.tabId!

    const res = await service.mockupUpsert({
      tabId,
      variantId: 'v-node',
      title: 'Node Crop Test',
      width: 585,
      height: 270,
      html: `
        <mc-control node="/main_panel" width="160" height="80" />
        <mc-control node="/main_panel/title_label" width="120" height="20" />
      `
    })
    expect(isOk(res)).toBe(true)
    if (!isOk(res)) return

    expect(renderSizes).toEqual([{ width: 585, height: 270 }])
    expect(res.value.controls).toHaveLength(2)
    expect(res.value.controls.every((c) => c.ok)).toBe(true)
    expect(res.value.compiledHtml).toContain('Demo Title')
    expect(res.value.compiledHtml).toContain('nw-mc-ctrl-wrap')
    expect(res.value.previewPngBase64).toBe('iVBORw0KGgoAAAANSUhEUg==')
  })

  it('enforces the 24 <mc-control> quota per mockup', async () => {
    const proj = makeMockupProject()
    const { service } = makeService(proj)
    const opened = await service.openProject({ projectId: proj.id })
    expect(isOk(opened)).toBe(true)
    if (!isOk(opened)) return
    const tabId = opened.value.tabId!

    const many = Array.from(
      { length: 26 },
      () => '<mc-control ref="demo_hud.main_panel" width="32" height="16" />'
    ).join('')
    const res = await service.mockupUpsert({ tabId, variantId: 'q', title: 'Quota', html: many })
    expect(isOk(res)).toBe(true)
    if (!isOk(res)) return
    expect(res.value.controls).toHaveLength(24)
    expect(res.value.warnings.filter((w) => w.code === 'quota_exceeded')).toHaveLength(2)
  })
})
