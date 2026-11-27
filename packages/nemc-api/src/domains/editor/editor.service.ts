import { fail, isOk, ok, type Result, mapOk } from '@workbench/shared'
import type { ApprovalRegistry } from '../../approval/approval'
import {
  changeItemStatus,
  getApplyContent,
  getCategory,
  getCollectionList,
  getCommonConfig,
  getItemGuide,
  getAchievementPermission,
  getMcConstants,
  getOfficialLinkage,
  getPETagList,
  getUserInfo,
  postCategory,
  postItemGuide
} from '../../endpoints/endpoints.gen'
import { asArray, asRecord, readFlag, readNumber, readString, type Raw } from '../../mapping/read'
import type { Transport } from '../../transport/transport'
import { toSaveBody } from './editor-body.mapper'
import {
  EDITOR_SETTING_NAMES,
  toCollections,
  toEditorConsts,
  toEditorSettings,
  toEditorUser,
  toItemOptions,
  toJointActivities,
  toTagLibrary,
  type EditorSettingName
} from './editor-context.mapper'
import { toEditorDetail } from './editor-detail.mapper'
import { downloadResUrl } from '../../endpoints/studio'
import type {
  ApplyReviewInput,
  EditorConsts,
  EditorDetail,
  EditorSaveInput,
  EditorSettings,
  EditorUser,
  JointActivity,
  NamedOption,
  QueueOutcome,
  SaveOutcome
} from './editor.types'

/** 手机版组件的新建与编辑（docs/internal/platform/features/components.md §4.7–§4.10）。 */
export interface EditorService {
  user(): Promise<Result<EditorUser>>
  consts(): Promise<Result<EditorConsts>>
  /** 读取失败的配置按空处理，不阻塞编辑页。 */
  settings(): Promise<Result<EditorSettings>>
  tagLibrary(): Promise<Result<string[]>>
  jointActivities(): Promise<Result<JointActivity[]>>
  /** 联机大厅能否开启成就功能（items/achievement_permit/ 的 permit）。 */
  achievementPermission(): Promise<Result<boolean>>
  detail(itemId: string): Promise<Result<EditorDetail>>
  /** 组件当前的资源包，返回尚未读取的响应（官方工作站“下载组件源码”使用的端点）。 */
  downloadPackage(itemId: string, signal?: AbortSignal): Promise<Result<Response>>
  searchPrerequisites(keyword: string): Promise<Result<{ id: string; name: string }[]>>
  searchCollections(keyword: string): Promise<Result<NamedOption[]>>
  /** 以当前详情为底保存；itemId 为 null 时新建。checkApply 为 null 时不带该字段（提交审核）。 */
  save(
    itemId: string | null,
    input: EditorSaveInput,
    checkApply: boolean | null
  ): Promise<Result<SaveOutcome>>
  guide(itemId: string, guideId: string): Promise<Result<{ title: string; contentHtml: string }>>
  saveGuide(
    itemId: string,
    guide: { id: string | null; title: string; contentHtml: string }
  ): Promise<Result<{ guideId: string }>>
  removeGuide(itemId: string, guideId: string): Promise<Result<null>>
  /** 提交审核属于 L3：调用方须在界面确认之后再调用，这里签发一次性凭证。 */
  applyReview(itemId: string, input: ApplyReviewInput): Promise<Result<QueueOutcome>>
}

const map = <T, U>(result: Result<T>, fn: (value: T) => U): Result<U> => mapOk(result, (v) => fn(v))

const toQueue = (data: unknown): QueueOutcome => {
  const d = asRecord(data)
  return {
    needCheckApply: readFlag(d['need_check_apply']),
    queueLength: readNumber(d['queue_length'])
  }
}

/** 槽位 ID → mc_consts 中的 version，保存图片槽位时回传。 */
function channelVersions(consts: unknown): Raw {
  const list = asArray(asRecord(asRecord(consts)['channel'])['pe']).map(asRecord)
  return Object.fromEntries(list.map((c) => [String(readNumber(c['id'])), c['version']]))
}

type Reads = Omit<EditorService, 'save' | 'saveGuide' | 'removeGuide' | 'applyReview'>
type Query = Record<string, string | number | boolean | undefined>

function createReads(transport: Transport): Reads {
  const get = (path: string, query?: Query) => transport.request({ method: 'GET', path, query })
  const setting = async (name: EditorSettingName): Promise<Raw> => {
    const result = await get(getCommonConfig.path(name))
    return isOk(result) ? asRecord(asRecord(result.value)['setting']) : {}
  }
  return {
    user: async () => map(await get(getUserInfo.path()), toEditorUser),
    consts: async () => map(await get(getMcConstants.path()), toEditorConsts),
    settings: async () => {
      const values = await Promise.all(EDITOR_SETTING_NAMES.map(setting))
      const named = Object.fromEntries(EDITOR_SETTING_NAMES.map((n, i) => [n, values[i] ?? {}]))
      return ok(toEditorSettings(named as Record<EditorSettingName, Raw>))
    },
    tagLibrary: async () => map(await get(getPETagList.path()), toTagLibrary),
    jointActivities: async () => map(await get(getOfficialLinkage.path()), toJointActivities),
    achievementPermission: async () =>
      map(await get(getAchievementPermission.path()), (d) => readFlag(asRecord(d)['permit'])),
    detail: async (id) => map(await get(getCategory.path('pe', id)), (d) => toEditorDetail(d, id)),
    downloadPackage: (id, signal) =>
      transport.stream({ path: downloadResUrl.path('pe', id), signal }),
    searchPrerequisites: async (keyword) =>
      map(
        await get(getApplyContent.path('pe'), {
          pri_type: 9,
          item_name: keyword,
          start: 0,
          span: 20
        }),
        toItemOptions
      ),
    searchCollections: async (keyword) =>
      map(
        await get(getCollectionList.path(), { start: 0, span: 10, fuzzy_key: keyword }),
        toCollections
      ),
    guide: async (itemId, guideId) =>
      map(await get(getItemGuide.path(itemId, guideId)), (data) => {
        const d = asRecord(data)
        return { title: readString(d['title']), contentHtml: readString(d['content']) }
      })
  }
}

function createWrites(
  transport: Transport,
  approvals: ApprovalRegistry | undefined
): Omit<EditorService, keyof Reads> {
  const send = (method: 'POST' | 'PUT', path: string, body: unknown) =>
    transport.request({ method, path, body })
  return {
    async save(itemId, input, checkApply) {
      const [base, consts] = await Promise.all([
        itemId ? transport.request({ method: 'GET', path: getCategory.path('pe', itemId) }) : null,
        transport.request({ method: 'GET', path: getMcConstants.path() })
      ])
      if (base && !isOk(base)) return base
      if (!isOk(consts)) return consts
      const body = toSaveBody(
        input,
        base ? asRecord(base.value) : null,
        channelVersions(consts.value)
      )
      if (checkApply !== null) body['is_check_apply'] = checkApply
      const result = await send('POST', postCategory.path('pe', itemId ?? undefined), body)
      return map(result, (data) => ({
        itemId: readString(asRecord(data)['item_id']) || (itemId ?? ''),
        ...toQueue(data)
      }))
    },
    saveGuide: async (itemId, guide) => {
      const action = guide.id ? 'update' : 'create'
      const body = { guide_id: guide.id ?? '', title: guide.title, content: guide.contentHtml }
      const result = await send('POST', postItemGuide.path(action, itemId), body)
      return map(result, (data) => ({
        guideId: readString(asRecord(data)['guide_id']) || (guide.id ?? '')
      }))
    },
    removeGuide: async (itemId, guideId) =>
      map(
        await send('POST', postItemGuide.path('remove', itemId), { guide_id: guideId }),
        () => null
      ),
    applyReview: async (itemId, input) => {
      if (!approvals) return fail('invalid', '审核类操作缺少有效的审批凭证，请求未发出')
      const conflict = input.conflict
      // 范围含 0（全部）时不发送 conflict_notify_type
      const scoped = conflict && conflict.notify !== 0 && !conflict.scopes.includes(0)
      const body = {
        apply_review_text: input.text,
        is_check_apply: input.checkApply,
        ...(conflict ? { conflict_notify: conflict.notify } : {}),
        ...(scoped ? { conflict_notify_type: [...conflict.scopes] } : {})
      }
      const target = { channel: 'pe', itemId, action: 'apply_review' }
      const result = await transport.request({
        method: 'PUT',
        path: changeItemStatus.path('pe', itemId, 'apply_review'),
        body,
        approval: { token: approvals.issue(target), target }
      })
      return map(result, toQueue)
    }
  }
}

/** approvals 须与 transport 使用同一个登记处，否则提交审核会被拒绝、不会发出。 */
export function createEditorService(
  transport: Transport,
  approvals?: ApprovalRegistry
): EditorService {
  return { ...createReads(transport), ...createWrites(transport, approvals) }
}
