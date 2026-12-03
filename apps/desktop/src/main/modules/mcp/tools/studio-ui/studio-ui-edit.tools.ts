/** 编辑器 · UI 设计（扁平 Schema 草稿态/画布态编辑、原子批量事务、检查点回滚、撤销重做与落盘保存）。 */
import { z } from 'zod'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import {
  JSON_UI_CONTROL_KINDS,
  type JsonUiMutationInput
} from '../../../../../shared/dto/studio-editor'
import { defineTool } from '../define'
import { pickRenderQuery, renderQueryInput, summarizeScene, tabIdSchema } from './studio-ui.tools'

const nodePathSchema = z.string().trim().min(1).max(1024)

const MUTATION_KINDS = [
  'add',
  'delete',
  'duplicate',
  'rename',
  'setProps',
  'toggleVisible',
  'setBaseScreen',
  'paste',
  'move'
] as const

/** 扁平化控件变更参数（精简描述以控制单工具 Schema 体积）。 */
const flatMutationSchema = z.object({
  kind: z.enum(MUTATION_KINDS).describe('变更类型'),
  parentPath: nodePathSchema.optional().describe('父路径（add/paste 必填，如 /main 或 /）'),
  controlType: z.enum(JSON_UI_CONTROL_KINDS).optional().describe('控件类型（add 必填）'),
  targetPath: nodePathSchema
    .optional()
    .describe('目标路径（delete/duplicate/rename/setProps/toggleVisible/setBaseScreen/move 必填）'),
  nextName: z.string().trim().min(1).max(128).optional().describe('新名（rename 必填）'),
  patch: z.looseObject({}).optional().describe('属性补丁（setProps 必填，null 删属性）'),
  inherit: z.boolean().optional().describe('继承 base_screen（setBaseScreen 必填）'),
  key: z
    .string()
    .trim()
    .min(1)
    .max(256)
    .optional()
    .describe('定义键名，支持 name@base（paste 必填）'),
  control: z.looseObject({}).optional().describe('控件对象（paste 必填）'),
  newParentPath: nodePathSchema.optional().describe('新父路径（move 必填）'),
  index: z.number().int().min(0).max(2048).optional().describe('插入下标（move 可选）')
})

type FlatMutation = z.infer<typeof flatMutationSchema>

const missingField = (kind: string, field: string): Result<never> =>
  fail('invalid', `mutation(kind=${kind}) 缺少必填字段 ${field}`, {
    code: 'editor_mutation_invalid'
  })

const FLAT_PARSERS: Record<FlatMutation['kind'], (m: FlatMutation) => Result<JsonUiMutationInput>> =
  {
    add: (m) => {
      if (!m.parentPath) return missingField('add', 'parentPath')
      if (!m.controlType) return missingField('add', 'controlType')
      return ok({ kind: 'add', parentPath: m.parentPath, controlType: m.controlType })
    },
    delete: (m) =>
      m.targetPath
        ? ok({ kind: 'delete', targetPath: m.targetPath })
        : missingField('delete', 'targetPath'),
    duplicate: (m) =>
      m.targetPath
        ? ok({ kind: 'duplicate', targetPath: m.targetPath })
        : missingField('duplicate', 'targetPath'),
    rename: (m) => {
      if (!m.targetPath) return missingField('rename', 'targetPath')
      if (!m.nextName) return missingField('rename', 'nextName')
      return ok({ kind: 'rename', targetPath: m.targetPath, nextName: m.nextName })
    },
    setProps: (m) => {
      if (!m.targetPath) return missingField('setProps', 'targetPath')
      if (!m.patch) return missingField('setProps', 'patch')
      return ok({ kind: 'setProps', targetPath: m.targetPath, patch: m.patch })
    },
    toggleVisible: (m) =>
      m.targetPath
        ? ok({ kind: 'toggleVisible', targetPath: m.targetPath })
        : missingField('toggleVisible', 'targetPath'),
    setBaseScreen: (m) => {
      if (!m.targetPath) return missingField('setBaseScreen', 'targetPath')
      if (m.inherit === undefined) return missingField('setBaseScreen', 'inherit')
      return ok({ kind: 'setBaseScreen', targetPath: m.targetPath, inherit: m.inherit })
    },
    paste: (m) => {
      if (!m.parentPath) return missingField('paste', 'parentPath')
      if (!m.key) return missingField('paste', 'key')
      if (!m.control) return missingField('paste', 'control')
      return ok({ kind: 'paste', parentPath: m.parentPath, key: m.key, control: m.control })
    },
    move: (m) => {
      if (!m.targetPath) return missingField('move', 'targetPath')
      if (!m.newParentPath) return missingField('move', 'newParentPath')
      return ok({
        kind: 'move',
        targetPath: m.targetPath,
        newParentPath: m.newParentPath,
        ...(m.index !== undefined ? { index: m.index } : {})
      })
    }
  }

function parseFlatMutation(raw: FlatMutation): Result<JsonUiMutationInput> {
  return FLAT_PARSERS[raw.kind](raw)
}

const editTargetSchema = z
  .enum(['draft', 'live'])
  .default('draft')
  .describe(
    '写入目标：draft（默认，独立草稿提案，不打扰当前画布，用户对比确认后应用）或 live（直接修改内存画布）'
  )

export const studioUiMutate = defineTool({
  name: 'studio_ui_mutate',
  group: 'studio_ui',
  risk: 'local',
  title: '单步编辑 UI 控件',
  description:
    '对内存中 JSON UI 会话执行单步控件修改（add/setProps/rename/duplicate/delete/paste/toggleVisible/setBaseScreen/move），默认写入独立草稿提案（target="draft"）便于用户前后截图对比，不直接修改磁盘文件。',
  input: {
    tabId: tabIdSchema,
    target: editTargetSchema,
    mutation: flatMutationSchema.describe('要执行的控件变更指令'),
    ...renderQueryInput
  },
  async run(args, { call }) {
    const parsed = parseFlatMutation(args.mutation)
    if (!isOk(parsed)) return parsed
    const res = await call('studio-editor:jsonui-mutate', {
      tabId: args.tabId,
      mutation: parsed.value,
      notifyRenderer: true,
      skipRaster: true,
      ...pickRenderQuery(args)
    })
    return isOk(res) ? ok(summarizeScene(res.value, { includeLayout: false })) : res
  }
})

export const studioUiBatch = defineTool({
  name: 'studio_ui_batch',
  group: 'studio_ui',
  risk: 'local',
  title: '原子批量编辑 UI 控件',
  description:
    '以原子事务批量执行多步 JSON UI 变更（最多 64 步）：任一步失败整体回滚不污染文档；默认写入独立草稿提案（target="draft"）供用户前后画布对比与一键应用，不直接写盘。',
  input: {
    tabId: tabIdSchema,
    target: editTargetSchema,
    mutations: z
      .array(flatMutationSchema)
      .min(1)
      .max(64)
      .describe('按顺序执行的变更指令数组（全部成功才会提交）'),
    ...renderQueryInput
  },
  async run(args, { call }) {
    const parsedList: JsonUiMutationInput[] = []
    for (const [i, raw] of args.mutations.entries()) {
      const parsed = parseFlatMutation(raw)
      if (!isOk(parsed)) {
        return fail('invalid', `第 ${i + 1} 步参数无效：${parsed.message}`, {
          code: 'editor_mutation_invalid'
        })
      }
      parsedList.push(parsed.value)
    }
    const res = await call('studio-editor:jsonui-batch', {
      tabId: args.tabId,
      mutations: parsedList,
      notifyRenderer: true,
      skipRaster: true,
      ...pickRenderQuery(args)
    })
    if (!isOk(res)) return res
    return ok({
      applied: res.value.applied,
      highlightPaths: res.value.highlightPaths,
      scene: summarizeScene(res.value.scene, { includeLayout: false })
    })
  }
})

export const studioUiCheckpoint = defineTool({
  name: 'studio_ui_checkpoint',
  group: 'studio_ui',
  risk: 'local',
  title: '管理 UI 会话检查点',
  description:
    '管理当前 JSON UI 内存会话的快照检查点：action=create 创建命名快照（推荐在大改前调用），action=list 列出已有快照，action=restore 回滚到指定 checkpointId 并实时刷新画布（回滚本身也入撤销栈）。',
  input: {
    tabId: tabIdSchema,
    action: z.enum(['create', 'list', 'restore']).describe('操作类型：create / list / restore'),
    label: z.string().trim().max(80).optional().describe('action=create 时的检查点名称'),
    checkpointId: z.string().trim().max(128).optional().describe('action=restore 时的检查点 ID'),
    ...renderQueryInput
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
    const res = await call('studio-editor:checkpoint-restore', {
      tabId: args.tabId,
      checkpointId: args.checkpointId,
      notifyRenderer: true,
      skipRaster: true,
      ...pickRenderQuery(args)
    })
    return isOk(res) ? ok(summarizeScene(res.value, { includeLayout: false })) : res
  }
})

export const studioUiUndo = defineTool({
  name: 'studio_ui_undo',
  group: 'studio_ui',
  risk: 'local',
  title: '撤销或重做 UI 编辑',
  description: '对指定 JSON UI 内存会话执行撤销（undo）或重做（redo），并实时同步编辑器画布。',
  input: {
    tabId: tabIdSchema,
    direction: z.enum(['undo', 'redo']).default('undo').describe('undo 撤销，redo 重做'),
    ...renderQueryInput
  },
  async run(args, { call }) {
    const channel =
      args.direction === 'redo' ? 'studio-editor:history-redo' : 'studio-editor:history-undo'
    const res = await call(channel, {
      tabId: args.tabId,
      notifyRenderer: true,
      skipRaster: true,
      ...pickRenderQuery(args)
    })
    return isOk(res) ? ok(summarizeScene(res.value, { includeLayout: false })) : res
  }
})

export const studioUiSave = defineTool({
  name: 'studio_ui_save',
  group: 'studio_ui',
  risk: 'write',
  title: '保存 UI 会话到磁盘',
  description:
    '将指定 JSON UI 内存会话的当前内容原子写回磁盘文件（保留 JSONC 注释与键序），并清除未保存标记。属于本地写盘操作，默认询问用户确认。',
  input: {
    tabId: tabIdSchema
  },
  run: async (args, { call }) => call('studio-editor:session-save', { tabId: args.tabId })
})
