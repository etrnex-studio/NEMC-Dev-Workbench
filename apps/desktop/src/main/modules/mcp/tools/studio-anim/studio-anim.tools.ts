/** 编辑器 · 模型动作（会话、检查、多视角图与动图渲染、草稿/检查点与只读校验/保存）。 */
import { z } from 'zod'
import { fail, isOk, ok } from '@workbench/shared'
import type { ToolContent } from '@workbench/mcp-server'
import { defineTool, richResult } from '../define'
import {
  animTabIdSchema,
  exportTargetPlatformSchema,
  motionTrailSpecSchema,
  viewAngleSchema
} from './studio-anim.schemas'

export const studioAnimSessions = defineTool({
  name: 'studio_anim_sessions',
  group: 'studio_anim',
  risk: 'read',
  title: '列出模型与动作会话',
  description:
    '列出当前打开的 model_anim 编辑器窗口与标签页会话（文件路径、资产子模式、挂载的 .animation.json、脏状态、是否有未应用 draft、预览人偶与剪辑列表概览）。',
  input: {
    projectId: z.string().trim().min(1).max(64).optional().describe('可选，按项目 ID 筛选')
  },
  run: async (args, { call }) =>
    call('studio-editor:anim-sessions', {
      ...(args.projectId ? { projectId: args.projectId } : {})
    })
})

export const studioAnimOpen = defineTool({
  name: 'studio_anim_open',
  group: 'studio_anim',
  risk: 'local',
  title: '打开或预览模型动作',
  description:
    '打开或聚焦模型/动作文件标签页（支持 .geo.json / .animation.json / .animation_controllers.json / .bbmodel），也可不传路径直接以内置 steve/alex 标准人偶开启预览会话，或为已打开的模型标签页挂载指定 .animation.json。',
  input: {
    projectId: z.string().trim().min(1).max(64).describe('本地项目 ID'),
    filePath: z
      .string()
      .trim()
      .min(1)
      .max(1024)
      .optional()
      .describe('相对或绝对资产路径；省略且传 builtinVariant 时以内置人偶开启'),
    animationPath: z
      .string()
      .trim()
      .min(1)
      .max(1024)
      .optional()
      .describe('打开模型时同步挂载的 .animation.json 路径'),
    builtinVariant: z
      .enum(['steve', 'alex'])
      .optional()
      .describe('内置人偶预览变体（steve / alex）'),
    clipName: z.string().trim().min(1).max(128).optional().describe('打开后默认激活的动画剪辑名'),
    focus: z.boolean().optional().describe('是否聚焦编辑器窗口')
  },
  run: async (args, { call }) => call('studio-editor:anim-open', args)
})

export const studioAnimInspect = defineTool({
  name: 'studio_anim_inspect',
  group: 'studio_anim',
  risk: 'read',
  title: '检查骨骼语义与姿态 FK',
  description:
    '检查模型骨骼语义结构（Auto-Rig 角色映射）、锁定骨（lockedBones）、多段脊柱链与权重（spineChain / spineWeights）、IK 链与 3 段柔弯配置（ikChains）、3 段 DQS 弯折配置、战斗姿态基准（stanceBasePose）、剪辑关键帧与战斗帧窗口摘要、附着道具与挂载音效，并计算指定时刻 timeSec 下全部骨骼世界 FK 坐标与局部姿态；可选只读执行导出兼容性校验（includeValidation）。',
  input: {
    tabId: animTabIdSchema,
    target: z
      .enum(['live', 'draft'])
      .optional()
      .describe('默认自动：存在 draft 时优先读取 draft，也可显式指定 live/draft'),
    clipName: z.string().trim().min(1).max(128).optional().describe('指定检查的剪辑名'),
    timeSec: z.number().finite().min(0).max(3600).optional().describe('采样时刻（秒），默认 0'),
    includeTracks: z
      .boolean()
      .optional()
      .describe('是否返回关键帧通道详情（默认 false 只返回摘要防 token 膨胀）'),
    includeAllCubes: z.boolean().optional().describe('默认 false 裁剪 cube 列表以保持紧凑'),
    includeValidation: z.boolean().optional().describe('是否附带 Bedrock/Java 只读兼容性校验诊断')
  },
  run: async (args, { call }) => call('studio-editor:anim-inspect', args)
})

export const studioAnimRenderSheet = defineTool({
  name: 'studio_anim_render_sheet',
  group: 'studio_anim',
  risk: 'read',
  title: '渲染动作多视角预览图',
  description:
    '调度渲染器进程 WebGL2 离屏 FBO 多时刻 × 多视角（three_quarter / front / side / top）渲染当前动作 Contact Sheet（支持 PNG/WebP 与最多 8 路 3D 速度热力 Tube 轨迹，支持骨骼/定位点与 prop:<id>:tip），并在 richResult 中同时回传图片块、数值化运动学诊断指标与轨迹峰值速度指标（trailMetrics）。',
  input: {
    tabId: animTabIdSchema,
    target: z
      .enum(['live', 'draft', 'overlay'])
      .optional()
      .describe(
        '默认 overlay（有草稿时同屏渲染 Live + 半透明 Draft 叠影），也可单独渲染 live 或 draft'
      ),
    clipName: z.string().trim().min(1).max(128).optional().describe('指定渲染的剪辑名'),
    timestamps: z
      .array(z.number().finite().min(0).max(3600))
      .min(1)
      .max(8)
      .optional()
      .describe('采样时刻列表（秒），默认按剪辑长度均分 4 帧'),
    views: z
      .array(viewAngleSchema)
      .min(1)
      .max(4)
      .optional()
      .describe('视角列表，默认 ["three_quarter", "front", "side"]'),
    cellWidth: z.number().int().min(128).max(512).optional().describe('单格宽（px），默认 256'),
    cellHeight: z.number().int().min(128).max(512).optional().describe('单格高（px），默认 256'),
    showGuides: z.boolean().optional().describe('是否显示地面网格与质心投影标记，默认 true'),
    outputFormat: z
      .enum(['png', 'webp'])
      .optional()
      .describe('输出格式：png（默认）或 webp（无 DOM 环境自动回退 png）'),
    motionTrails: z
      .array(motionTrailSpecSchema)
      .max(8)
      .optional()
      .describe('3D 运动轨迹叠加配置（最多 8 路，支持速度热力着色与 prop:<id>:tip 刀尖轨迹）')
  },
  async run(args, { call }) {
    const res = await call('studio-editor:anim-render-sheet', args)
    if (!isOk(res)) return res
    const { pngBase64, imageBase64, ...meta } = res.value
    const data = imageBase64 ?? pngBase64
    const mimeType = res.value.mimeType ?? 'image/png'
    const content: ToolContent[] = [
      { type: 'image', data, mimeType },
      { type: 'text', text: JSON.stringify(meta, null, 2) }
    ]
    return ok(richResult(content))
  }
})

export const studioAnimRenderPreviewClip = defineTool({
  name: 'studio_anim_render_preview_clip',
  group: 'studio_anim',
  risk: 'read',
  title: '渲染动作循环预览动图',
  description:
    '调度渲染器进程 WebGL2 离屏 FBO 导出慢放或原速循环预览动图（GIF89a / APNG，支持 0.25x / 0.5x / 1x 倍速、6~24 fps、2~48 帧、128~384px 分辨率、3D 速度热力轨迹与 <=3.2MB 体积上限），经 richResult 回传动图块与帧率、时长及轨迹指标。',
  input: {
    tabId: animTabIdSchema,
    target: z
      .enum(['live', 'draft', 'overlay'])
      .optional()
      .describe('默认 overlay（有草稿时叠影渲染），也可指定 live 或 draft'),
    clipName: z.string().trim().min(1).max(128).optional().describe('指定渲染的剪辑名'),
    view: viewAngleSchema.optional().describe('单机位视角，默认 three_quarter'),
    format: z.enum(['gif', 'apng']).optional().describe('输出动图格式：gif（默认）或 apng'),
    playbackSpeed: z
      .enum(['0.25x', '0.5x', '1x'])
      .optional()
      .describe('回放倍速：0.25x / 0.5x / 1x（默认 1x）'),
    fps: z.number().int().min(6).max(24).optional().describe('输出帧率（6~24，默认 12）'),
    maxFrames: z.number().int().min(2).max(48).optional().describe('最大帧数（2~48，默认 24）'),
    width: z.number().int().min(128).max(384).optional().describe('画幅宽度（128~384，默认 256）'),
    height: z.number().int().min(128).max(384).optional().describe('画幅高度（128~384，默认 256）'),
    startTimeSec: z.number().finite().min(0).max(3600).optional().describe('截取起始时刻（秒）'),
    endTimeSec: z.number().finite().min(0).max(3600).optional().describe('截取结束时刻（秒）'),
    showGuides: z.boolean().optional().describe('是否显示地面网格与质心投影标记，默认 true'),
    motionTrails: z
      .array(motionTrailSpecSchema)
      .max(8)
      .optional()
      .describe('3D 运动轨迹叠加配置（最多 8 路，支持速度热力着色与 prop:<id>:tip）')
  },
  async run(args, { call }) {
    const res = await call('studio-editor:anim-render-preview-clip', args)
    if (!isOk(res)) return res
    const { dataBase64, ...meta } = res.value
    const content: ToolContent[] = [
      { type: 'image', data: dataBase64, mimeType: res.value.mimeType },
      { type: 'text', text: JSON.stringify(meta, null, 2) }
    ]
    return ok(richResult(content))
  }
})

function summarizeAnimDraftCompare(val: {
  readonly baseAnimText: string | null
  readonly draftAnimText: string | null
  readonly baseSidecarJson: string | null
  readonly draftSidecarJson: string | null
}) {
  return {
    baseAnimChars: val.baseAnimText?.length ?? 0,
    draftAnimChars: val.draftAnimText?.length ?? 0,
    baseSidecarChars: val.baseSidecarJson?.length ?? 0,
    draftSidecarChars: val.draftSidecarJson?.length ?? 0
  }
}

export const studioAnimDraftOps = defineTool({
  name: 'studio_anim_draft_ops',
  group: 'studio_anim',
  risk: 'local',
  title: '管理动作草稿提案',
  description:
    '管理当前 model_anim 会话的独立草稿提案：compare（返回 Live vs Draft 逐骨骼关键帧/战斗帧/Sidecar 差异及 baseChanged 状态）、apply（原子提交到 Live 画布并入撤销栈）或 discard（丢弃草稿并清除视口叠影）。',
  input: {
    tabId: animTabIdSchema,
    action: z.enum(['compare', 'apply', 'discard']).describe('草稿操作：compare / apply / discard'),
    overwrite: z.boolean().optional().describe('当 baseChanged=true 时必须传 true 才覆盖应用')
  },
  async run(args, { call }) {
    if (args.action === 'discard') {
      return call('studio-editor:anim-draft-discard', { tabId: args.tabId, notifyRenderer: true })
    }
    if (args.action === 'apply') {
      const ov = args.overwrite !== undefined ? { overwrite: args.overwrite } : {}
      return call('studio-editor:anim-draft-apply', {
        tabId: args.tabId,
        ...ov,
        notifyRenderer: true
      })
    }
    const res = await call('studio-editor:anim-draft-preview', { tabId: args.tabId })
    if (!isOk(res)) return res
    const {
      baseAnimText: _b,
      draftAnimText: _d,
      baseSidecarJson: _bs,
      draftSidecarJson: _ds,
      ...rest
    } = res.value
    return ok({ ...rest, ...summarizeAnimDraftCompare(res.value) })
  }
})

export const studioAnimCheckpoint = defineTool({
  name: 'studio_anim_checkpoint',
  group: 'studio_anim',
  risk: 'local',
  title: '管理动作会话检查点',
  description:
    '创建、列出或一键回滚模型/动作会话检查点快照（含剪辑文本、mountedAnim 文本与 rigSidecar 状态）。',
  input: {
    tabId: animTabIdSchema,
    action: z.enum(['create', 'list', 'restore']).describe('操作类型：create / list / restore'),
    label: z.string().trim().min(1).max(80).optional().describe('create 时的检查点名称'),
    checkpointId: z.string().trim().min(1).max(64).optional().describe('restore 时的检查点 ID')
  },
  async run(args, { call }) {
    if (args.action === 'create') {
      return call('studio-editor:checkpoint-create', {
        tabId: args.tabId,
        ...(args.label ? { label: args.label } : {})
      })
    }
    if (args.action === 'list') {
      return call('studio-editor:checkpoint-list', { tabId: args.tabId })
    }
    if (!args.checkpointId) {
      return fail('invalid', 'action=restore 缺少必填字段 checkpointId', {
        code: 'invalid_request'
      })
    }
    return call('studio-editor:checkpoint-restore', {
      tabId: args.tabId,
      checkpointId: args.checkpointId,
      notifyRenderer: true
    })
  }
})

export const studioAnimValidate = defineTool({
  name: 'studio_anim_validate',
  group: 'studio_anim',
  risk: 'read',
  title: '只读校验动作与骨骼兼容性',
  description:
    '免弹窗只读校验当前动作与骨架配置在 Bedrock / GeckoLib 4 / PlayerAnimator 下的兼容性（默认 target=auto 优先校验草稿）：逐骨报告缺失与大小写不匹配骨名及建议骨名（missingBonesByClip）、精确计算 Bedrock Bezier 烘焙新增帧数（bedrockBakeEstimate），并返回待应用草稿差异（pendingDraftDiff）与未落盘磁盘差异（unsavedDiskDiff）。',
  input: {
    tabId: animTabIdSchema,
    target: z
      .enum(['auto', 'draft', 'live'])
      .optional()
      .describe('校验目标：auto（默认，存在草稿时优先校验草稿）、draft 或 live'),
    targetPlatform: exportTargetPlatformSchema
      .optional()
      .describe('校验目标平台：bedrock（默认）/ geckolib4 / player_animator / all'),
    clipName: z.string().trim().min(1).max(128).optional().describe('可选，仅针对指定剪辑校验')
  },
  run: async (args, { call }) => call('studio-editor:anim-validate', args)
})

export const studioAnimValidateSave = defineTool({
  name: 'studio_anim_validate_save',
  group: 'studio_anim',
  risk: 'write',
  title: '校验并保存动作会话',
  description:
    '对当前动作与骨骼配置执行 Bedrock / Java（GeckoLib 4 / PlayerAnimator）规范兼容性校验并写盘（纯只读预检请优先调用免弹窗的 studio_anim_validate）；confirmSave=false（默认）仅返回校验报告与待写盘清单，confirmSave=true 执行原子写盘并可选触发 MCDK 热重载。',
  input: {
    tabId: animTabIdSchema,
    targetPlatform: exportTargetPlatformSchema.optional().describe('校验目标平台，默认 bedrock'),
    confirmSave: z
      .boolean()
      .default(false)
      .describe('false 仅做干跑校验并返回待落盘清单；true 执行原子写盘'),
    includeDraft: z
      .boolean()
      .optional()
      .describe('若存在未应用 draft，传 true 会先自动应用 draft 再保存；默认 false 拦截提醒'),
    overwrite: z
      .boolean()
      .optional()
      .describe('当草稿基准自预览后发生变更（baseChanged=true）时，传 true 确认覆盖保存'),
    mcdkSaveId: z
      .string()
      .regex(/^s[0-9a-f]{10}$/)
      .optional()
      .describe('保存成功后可选触发对应运行中 MCDK 测试存档的 resources 动态重载')
  },
  async run(args, { call }) {
    const res = await call('studio-editor:anim-validate-save', {
      tabId: args.tabId,
      ...(args.targetPlatform ? { targetPlatform: args.targetPlatform } : {}),
      confirmSave: args.confirmSave,
      ...(args.includeDraft !== undefined ? { includeDraft: args.includeDraft } : {}),
      ...(args.overwrite !== undefined ? { overwrite: args.overwrite } : {}),
      ...(args.mcdkSaveId ? { mcdkSaveId: args.mcdkSaveId } : {})
    })
    if (!isOk(res) || !res.value.saved || !args.mcdkSaveId) return res
    const reloaded = await call('testing:reload', { saveId: args.mcdkSaveId, kind: 'resources' })
    return ok({
      ...res.value,
      mcdkReloadTriggered: isOk(reloaded),
      ...(isOk(reloaded) ? {} : { mcdkReloadError: reloaded.message })
    })
  }
})
