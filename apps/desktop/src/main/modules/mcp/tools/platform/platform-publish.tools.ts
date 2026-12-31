/** 开发者平台发布与审核类写入工具：打包上传项目资源包、保存组件编辑/攻略、自测、提审、上架与加急。 */
import { z } from 'zod'
import { fail, isOk, ok } from '@workbench/shared'
import { PROJECT_ID } from '@workbench/workspace-core'
import type { EditorContextView, EditorFormInput } from '../../../../../shared/dto/editor'
import {
  formatValidationIssues,
  imageSlots,
  mergeEditorFormPatch,
  PENDING_PACK_NAME,
  validate,
  visibility
} from '../../../../../shared/editor'
import {
  editorFormPatchSchema,
  editorFormSchema,
  type EditorFormPatch
} from '../../../../../shared/editor/editor-form.schema'
import { platformId } from '../../../../../shared/platform-ids.schema'
import { describeIssues, defineTool, type ApprovalArgs } from '../define'
import { itemId } from './platform.tools'

const CONFIRM =
  '这是对开发者平台的写入/审核类操作：只在用户明确要求时调用；未开启“强制解禁权限”时只能每次询问或停用，被拒绝时不要重试。'

interface PreparedEditorSave {
  readonly mergedForm: EditorFormInput
  readonly ctxView: EditorContextView
}

function summarizeCategory(form: EditorFormInput, ctxView: EditorContextView): string {
  const pri = ctxView.consts.priTypes.find((p) => p.id === form.priType)
  const priLabel = pri ? `${pri.title} (${form.priType})` : String(form.priType)
  if (form.subType === null) return priLabel
  const subs = ctxView.consts.subTypes[String(form.priType)] ?? []
  const sub = subs.find((s) => s.id === form.subType)
  const subLabel = sub ? `${sub.title} (${form.subType})` : String(form.subType)
  return `${priLabel} / ${subLabel}`
}

function summarizePricing(form: EditorFormInput): string {
  if (form.priceType === 'free') return '免费 (free)'
  if (form.priceType === 'nosale') return '非卖品 (nosale)'
  return `${form.priceType} · ${form.price} (档位 ${form.priceRank})`
}

function summarizeResources(form: EditorFormInput): string {
  const first = form.resources[0]
  if (!first) return '未附带资源包'
  const ver = first.addVersion ? '递增版本' : '不递增版本'
  return first.kind === 'upload'
    ? `新上传 uploadId=${first.uploadId} (${ver})`
    : `保留已有 id=${first.id} (${ver})`
}

function uploadedMediaFlags(form: EditorFormInput): readonly [boolean, string][] {
  const entries = Object.entries(form.channels)
  const uploaded = entries.filter(([, v]) => v?.kind === 'upload').map(([k]) => k)
  const kept = entries.filter(([, v]) => v?.kind === 'keep').map(([k]) => k)
  const ach = form.lobby?.achievement
  const achBg = ach ? ach.background : null
  return [
    [uploaded.length > 0, `新传槽位 [${uploaded.join(',')}]`],
    [kept.length > 0, `保留槽位 ${kept.length} 个`],
    [form.banner?.kind === 'upload', '新传 banner'],
    [form.video?.video?.kind === 'upload', '新传视频'],
    [form.video?.cover?.kind === 'upload', '新传视频封面'],
    [form.proof?.kind === 'upload', '新传版权证明'],
    [achBg?.kind === 'upload', '新传成就底图']
  ]
}

function clearedMediaFlags(patch: EditorFormPatch): readonly [boolean, string][] {
  const clearedChannels = Object.entries(patch.channels ?? {})
    .filter(([, v]) => v === null)
    .map(([k]) => k)
  const patchAch = patch.lobby?.achievement
  const clearedAchBg = Boolean(patchAch && patchAch.background === null)
  return [
    [clearedChannels.length > 0, `清空槽位 [${clearedChannels.join(',')}]`],
    [patch.banner === null, '清空 banner'],
    [patch.video === null || patch.video?.video === null, '清空视频'],
    [patch.video?.cover === null, '清空视频封面'],
    [patch.proof === null, '清空版权证明'],
    [clearedAchBg, '清空成就底图']
  ]
}

function summarizeMedia(form: EditorFormInput, patch: EditorFormPatch): string {
  const flags = [...uploadedMediaFlags(form), ...clearedMediaFlags(patch)]
  const parts = flags.filter(([hit]) => hit).map(([, text]) => text)
  return parts.length > 0 ? parts.join('；') : '无新增媒体'
}

function formatEditorApprovalArgs(
  args: {
    readonly itemId: string | null
    readonly form: EditorFormPatch
    readonly checkApply: boolean | null
  },
  prepared: PreparedEditorSave
): ApprovalArgs {
  const { mergedForm, ctxView } = prepared
  const rows: { key: string; value: string }[] = [
    { key: 'saveMode', value: args.itemId ? `更新已有组件 (${args.itemId})` : '新建组件' },
    { key: 'name', value: mergedForm.name },
    { key: 'category', value: summarizeCategory(mergedForm, ctxView) },
    { key: 'pricing', value: summarizePricing(mergedForm) },
    { key: 'resourcesSummary', value: summarizeResources(mergedForm) },
    { key: 'mediaSummary', value: summarizeMedia(mergedForm, args.form) },
    {
      key: 'infoSummary',
      value:
        mergedForm.info === null ? '保留原详情' : `已提供 HTML (${mergedForm.info.length} 字符)`
    },
    {
      key: 'checkApply',
      value: args.checkApply === null ? '不检查排队 (null)' : String(args.checkApply)
    }
  ]
  if (args.itemId !== null) {
    const keys = Object.keys(args.form)
    rows.push({ key: 'patchFields', value: keys.length > 0 ? keys.join(', ') : '(无改动字段)' })
  }
  return rows
}

export const platformUploadProjectPackage = defineTool({
  name: 'platform_upload_project_package',
  group: 'platform',
  risk: 'platform',
  title: '打包上传项目资源包',
  description: `把工作台登记的本地项目打包并上传为开发者平台资源包，返回 uploadId（以及新建组件时的 planId），供后续 platform_editor_save 与 project_bind 使用。${CONFIRM}`,
  input: {
    projectId: z.string().regex(PROJECT_ID).describe('本地项目 ID（26 位 ULID）'),
    componentId: itemId
      .nullable()
      .default(null)
      .describe('更新已有组件时传组件 ID；新建组件传 null'),
    priType: z
      .number()
      .int()
      .nullable()
      .default(null)
      .describe('一级类别码（如 2 AddOn、1 地图、3 材质光影）'),
    subType: z.number().int().nullable().default(null).describe('二级类别码，可为 null'),
    lobbySync: z.boolean().default(false).describe('是否联机大厅同步包')
  },
  run: async (args, { call }) => call('editor:upload-project-package', args)
})

export const platformEditorSave = defineTool({
  name: 'platform_editor_save',
  group: 'platform',
  risk: 'platform',
  title: '保存平台组件编辑',
  description: `新建（itemId=null）或更新（传 itemId）手机版组件表单。支持局部补丁：更新时仅传需改动的字段即可基于 platform_editor_item 合并；新建时自动按 editor:context 补全非核心默认值。替换资源包先用 platform_upload_project_package，上传槽位图（如 channels["5"] 图标、"1001"~"1003" 轮播图、video.cover 视频封面）先用 platform_upload_media 取得 uploadId。弹窗前自动完成全量业务校验与预检。${CONFIRM}`,
  input: {
    itemId: itemId.nullable().default(null).describe('已有组件 ID；新建组件传 null'),
    form: editorFormPatchSchema.describe(
      '组件编辑表单补丁（更新态传局部改动字段；新建态传名称、类别、定价、详情、资源包与图片等核心字段）'
    ),
    checkApply: z.boolean().nullable().default(true).describe('保存草稿传 true；不检查排队传 null')
  },
  async preflight(args, ctx) {
    const [ctxRes, itemRes] = await Promise.all([
      ctx.call('editor:context', null),
      args.itemId !== null ? ctx.call('editor:item', { id: args.itemId }) : Promise.resolve(null)
    ])
    if (!isOk(ctxRes)) return ctxRes
    if (itemRes && !isOk(itemRes)) return itemRes
    const merged = mergeEditorFormPatch(ctxRes.value, itemRes ? itemRes.value : null, args.form)
    const vis = visibility(merged.form, merged.env)
    if (args.form.channels && vis.images) {
      const allowed = new Set(
        imageSlots(merged.form, merged.env)
          .filter((slot) => !slot.notEnabled)
          .map((slot) => String(slot.id))
      )
      const invalidSlots = Object.keys(args.form.channels).filter((key) => !allowed.has(key))
      if (invalidSlots.length > 0) {
        return fail('invalid', `当前类别不支持图片槽位：${invalidSlots.join('、')}`, {
          code: 'media_slot_disallowed',
          params: { slotId: invalidSlots.join(',') }
        })
      }
    }
    const issues = validate(merged.form, merged.env, vis).filter(
      (i) => !(i.key === 'editor.rules.packType' && merged.form.pack?.name === PENDING_PACK_NAME)
    )
    if (issues.length > 0) {
      return fail('invalid', `组件表单校验未通过：\n${formatValidationIssues(issues)}`, {
        code: 'invalid_request'
      })
    }
    const parsed = editorFormSchema.safeParse(merged.input)
    if (!parsed.success) {
      return fail('invalid', describeIssues(parsed.error), { code: 'invalid_request' })
    }
    const preflightRes = await ctx.call('editor:preflight-save', {
      itemId: args.itemId,
      form: parsed.data,
      checkApply: args.checkApply
    })
    if (!isOk(preflightRes)) return preflightRes
    return ok({ mergedForm: parsed.data, ctxView: ctxRes.value })
  },
  formatApprovalArgs: formatEditorApprovalArgs,
  run: async (args, { call }, prepared) =>
    call('editor:save', {
      itemId: args.itemId,
      form: prepared.mergedForm,
      checkApply: args.checkApply
    })
})

export const platformGuideSave = defineTool({
  name: 'platform_guide_save',
  group: 'platform',
  risk: 'platform',
  title: '保存组件攻略',
  description: `新建或修改已有组件的攻略（立即生效，不随表单保存提交）。${CONFIRM}`,
  input: {
    itemId,
    guideId: platformId.nullable().default(null).describe('修改已有攻略时传攻略 ID；新建传 null'),
    title: z.string().trim().min(1).max(16).describe('攻略标题（最多 16 字）'),
    html: z.string().min(1).max(1_000_000).describe('攻略富文本 HTML')
  },
  run: async (args, { call }) => call('editor:guide-save', args)
})

export const platformSelfTest = defineTool({
  name: 'platform_self_test',
  group: 'platform',
  risk: 'platform',
  title: '组件自测与撤销自测',
  description: `发起（action=start）或撤销（action=cancel）指定平台组件的自测流程。${CONFIRM}`,
  input: {
    itemId,
    action: z
      .enum(['start', 'cancel'])
      .default('start')
      .describe('start 发起自测；cancel 撤销自测'),
    skipCheck: z.boolean().default(false).describe('是否跳过前置检查'),
    confirmQueue: z.boolean().default(false).describe('排队较长时确认继续排队')
  },
  async run(args, { call }) {
    if (args.action === 'cancel') return call('listing:cancel-self-test', { id: args.itemId })
    return call('listing:self-test', {
      id: args.itemId,
      skipCheck: args.skipCheck,
      confirmQueue: args.confirmQueue
    })
  }
})

export const platformApplyReview = defineTool({
  name: 'platform_apply_review',
  group: 'platform',
  risk: 'platform',
  title: '组件提审与撤销审核',
  description: `提交（action=submit）或撤销（action=cancel）指定平台组件的审核。${CONFIRM}`,
  input: {
    itemId,
    action: z
      .enum(['submit', 'cancel'])
      .default('submit')
      .describe('submit 提交审核；cancel 撤销审核'),
    text: z.string().max(500).default('').describe('本次提审的更新说明或备注'),
    confirmQueue: z.boolean().default(false).describe('排队较长时确认继续排队'),
    conflict: z
      .object({
        mode: z.union([z.literal(1), z.literal(2)]),
        scopes: z.array(z.number().int().min(0).max(99)).min(1).max(42)
      })
      .strict()
      .nullable()
      .default(null)
      .describe('可选的模组冲突声明')
  },
  async run(args, { call }) {
    if (args.action === 'cancel') return call('listing:cancel-review', { id: args.itemId })
    return call('listing:apply-review', {
      id: args.itemId,
      input: {
        text: args.text,
        confirmQueue: args.confirmQueue,
        conflict: args.conflict
      }
    })
  }
})

export const platformOnline = defineTool({
  name: 'platform_online',
  group: 'platform',
  risk: 'platform',
  title: '组件上架与定时上架',
  description: `执行组件立即上架、定时上架（传 at 时间戳）或取消定时上架（action=cancel_schedule）。${CONFIRM}`,
  input: {
    itemId,
    action: z
      .enum(['online', 'cancel_schedule'])
      .default('online')
      .describe('online 立即或定时上架；cancel_schedule 取消定时上架'),
    at: z
      .number()
      .int()
      .min(0)
      .nullable()
      .default(null)
      .describe('定时上架时间戳（毫秒）；null 为立即上架'),
    platform: z.enum(['pe', 'pc', 'all']).nullable().default(null).describe('上架平台范围，可选')
  },
  async run(args, { call }) {
    if (args.action === 'cancel_schedule') {
      return call('listing:cancel-schedule', { id: args.itemId })
    }
    return call('listing:online', {
      id: args.itemId,
      input: { at: args.at, platform: args.platform }
    })
  }
})

export const platformUrgent = defineTool({
  name: 'platform_urgent',
  group: 'platform',
  risk: 'platform',
  title: '申请加急审核',
  description: `为处于审核中的平台组件提交加急审核申请。${CONFIRM}`,
  input: {
    itemId,
    reason: z.string().trim().min(1).max(2000).describe('加急理由')
  },
  run: async ({ itemId: id, reason }, { call }) => call('listing:urgent', { id, reason })
})
