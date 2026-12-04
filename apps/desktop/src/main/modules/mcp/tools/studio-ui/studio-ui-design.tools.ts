/** 编辑器 · UI 设计（视觉设计稿预览与可用贴图/控件清单）：零脚本沙箱渲染，不直接改动 JSON UI 与磁盘文件。 */
import { z } from 'zod'
import { isOk, ok } from '@workbench/shared'
import type { ToolContent } from '@workbench/mcp-server'
import { defineTool, richResult } from '../define'
import { tabIdSchema } from './studio-ui.tools'

export const studioUiDesignAssets = defineTool({
  name: 'studio_ui_design_assets',
  group: 'studio_ui',
  risk: 'read',
  title: '查询 UI 可用贴图与控件',
  description:
    '扫描当前项目与原版/MODPC 资源包叠层栈中可用的 pack://textures/... 贴图路径与可引用 JSON UI 控件 ref。在生成 HTML 视觉设计稿（studio_ui_design_preview）或编辑控件前先调用，禁止凭空编造贴图路径或引用外链。',
  input: {
    tabId: tabIdSchema,
    query: z
      .string()
      .trim()
      .max(120)
      .optional()
      .describe('可选，按关键词筛选贴图路径或控件 ref（如 button / slot / panel）'),
    kind: z
      .enum(['all', 'textures', 'controls'])
      .default('all')
      .describe('筛选类型：all（全部）、textures（仅贴图）或 controls（仅控件 ref）'),
    limit: z
      .number()
      .int()
      .min(1)
      .max(120)
      .default(50)
      .describe('每类最多返回条目数（1~120，默认 50）')
  },
  run: async (args, { call }) =>
    call('studio-editor:design-assets', {
      tabId: args.tabId,
      ...(args.query ? { query: args.query } : {}),
      kind: args.kind,
      limit: args.limit
    })
})

export const studioUiDesignPreview = defineTool({
  name: 'studio_ui_design_preview',
  group: 'studio_ui',
  risk: 'local',
  title: '提交 HTML 视觉设计预览稿',
  description:
    '提交或更新一版零脚本 HTML/CSS/SVG 视觉概念预览稿并立即返回离屏渲染 PNG 截图供自审查（纯预览与多方案选型，不修改原文件也不直接改 JSON UI）。严禁外链 CDN/HTTP/file://；请以原界面骨架为底改造，优先用 <mc-control node="/path/to/control" [width="..." height="..." | scale="2"] [fit="contain|fill|cover"] />（按真实全屏视口孤立透明渲染原控件子树并原生光栅 MC 字体）、<mc-control ref="ns.ctrl" width="..." height="..." /> 复用已有控件，或用 <mc-control texture="pack://textures/..." width="..." height="..." [scale="2"] [tiled="true"] [tint="#rrggbb"] /> 走引擎真实九宫格（.json sidecar）渲染贴图，避免用 CSS background-size:100% 100% 硬拉九宫格贴图。返回的 controls 含每个控件的 naturalWidth/naturalHeight 供精准对齐比例；收到回传截图后必须亲自审图自检，有瑕疵则用同 variantId 迭代修正后再交用户评审。',
  input: {
    tabId: tabIdSchema,
    variantId: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .default('v1')
      .describe(
        '方案标识（如 v1 / v2 / minimal / scifi）：同 variantId 覆盖更新，不同值并列展示 A/B 方案'
      ),
    title: z.string().trim().min(1).max(80).describe('方案标题（简洁说明视觉方向）'),
    width: z
      .number()
      .int()
      .min(120)
      .max(1920)
      .default(512)
      .describe('设计稿视口逻辑宽度（默认 512，建议对齐当前画布 UI 尺寸）'),
    height: z
      .number()
      .int()
      .min(120)
      .max(1080)
      .default(288)
      .describe('设计稿视口逻辑高度（默认 288）'),
    html: z
      .string()
      .min(1)
      .max(120_000)
      .describe(
        'HTML 正文片段（零脚本，优先用 <mc-control node="/..." /> / <mc-control ref="..." /> 复用原控件，支持 pack://textures/... 与内联 <svg>）'
      ),
    css: z
      .string()
      .max(60_000)
      .optional()
      .describe('可选，配套样式表（禁止 @import 与外部 URL，支持 pack://textures/...）'),
    notes: z
      .string()
      .max(1000)
      .optional()
      .describe('可选，设计说明：配色、层级要点与后续落地的 JSON UI 结构/贴图规划')
  },
  async run(args, { call }) {
    const res = await call('studio-editor:mockup-upsert', {
      tabId: args.tabId,
      variantId: args.variantId,
      title: args.title,
      width: args.width,
      height: args.height,
      html: args.html,
      ...(args.css ? { css: args.css } : {}),
      ...(args.notes ? { notes: args.notes } : {})
    })
    if (!isOk(res)) return res
    const m = res.value
    const meta = {
      mockupId: m.id,
      variantId: m.variantId,
      title: m.title,
      width: m.width,
      height: m.height,
      controls: m.controls,
      packAssets: m.packAssets,
      warnings: m.warnings,
      selfReviewRequired: Boolean(m.previewPngBase64)
    }
    const content: ToolContent[] = [{ type: 'text', text: JSON.stringify(meta, null, 2) }]
    if (m.previewPngBase64) {
      content.push({ type: 'image', data: m.previewPngBase64, mimeType: 'image/png' })
    }
    return ok(richResult(content))
  }
})
