import { pass, reject, type DemoRoute } from '../../demo/demo-router'
import {
  changeItemStatus,
  getAchievementPermission,
  getCategory,
  getCollectionList,
  getItemGuide,
  getOfficialLinkage,
  getPETagList,
  postCategory,
  postItemGuide
} from '../../endpoints/endpoints.gen'
import { asArray, asRecord, readString, type Raw } from '../../mapping/read'
import {
  DEMO_COLLECTIONS,
  DEMO_GUIDES,
  DEMO_JOINT,
  DEMO_TAGS,
  EDITOR_DEMO_CONSTS,
  seedItems,
  type DemoItem
} from './editor-records.demo'

export { EDITOR_DEMO_CONSTS, EDITOR_DEMO_USER, editorDemoSettings } from './editor-records.demo'

interface State {
  readonly items: Map<string, DemoItem>
  /** 保存成功后通知上架管理的演示数据，让新建的组件出现在列表里并能自测、提审。 */
  readonly onSaved: (item: DemoItem) => void
  readonly guides: Map<string, { title: string; content: string }>
  seq: number
  /** 保存与提审各演示一次排队确认。 */
  saveQueuePrompted: boolean
  reviewQueuePrompted: boolean
}

/** 上传凭证的 body 是上传响应 JSON；演示中直接取其中的地址回显。 */
function fileUrl(value: unknown): unknown {
  const record = asRecord(value)
  if (typeof record['body'] !== 'string') return value
  try {
    return readString(asRecord(JSON.parse(record['body']))['url'])
  } catch {
    return ''
  }
}

function stored(body: DemoItem): DemoItem {
  const video = asArray(body['video_info_list']).map((v) => {
    const o = asRecord(v)
    return { ...o, url: fileUrl(o['url']), cover: fileUrl(o['cover']) }
  })
  return {
    ...body,
    channel: asArray(body['channel']).map((c) => {
      const o = asRecord(c)
      return { ...o, channel_url: fileUrl(o['channel_url']) }
    }),
    banner_pic: fileUrl(body['banner_pic']),
    corp_proof_image: fileUrl(body['corp_proof_image']),
    video_info_list: video,
    res: asArray(body['res']).map((r, i) => {
      const o = asRecord(r)
      return { ...o, res_id: o['res_id'] ?? `r-new-${i}`, res_url: fileUrl(o['res_url']) }
    })
  }
}

/**
 * 新版编辑页不发送的字段：平台维护的只读字段，以及旧版表单才有的电脑版与服务器字段。
 * 演示平台收到时按真实平台的写法返回 params error 与字段原因。
 */
const NOT_ACCEPTED = [
  'status',
  'online_time',
  'create_time',
  'review_status',
  'item_version_list',
  'game_type',
  'host',
  'test_host',
  'pc_info',
  'pc_pri_type',
  'pc_sub_type'
]

// 推广图与证明截图只收地址字符串；成就与反作弊开关只收整数
const STRING_FIELDS = ['banner_pic', 'corp_proof_image']
const INTEGER_FIELDS = ['achievement_enabled', 'anti_cheat_enable']

function badBodyType(b: Raw): string | null {
  const pri = String(b['pri_type'] ?? '')
  const sub = Number(b['sub_type'])
  const list = (EDITOR_DEMO_CONSTS.sub_type.pe as Record<string, readonly Raw[]>)[pri] ?? []
  const config = list.find((s) => s['id'] === sub)
  const options = asArray(config?.['body_type']).map(asRecord)
  if (!options.length) return null
  return options.some((o) => o['id'] === b['body_type'])
    ? null
    : '参数错误（字段 _schema：请选择正确的皮肤体型）'
}

/** 请求体里第一个类型不对的字段，按真实平台的写法给出原因。 */
function badField(b: Raw): string | null {
  const notString = STRING_FIELDS.find((key) => key in b && typeof b[key] !== 'string')
  if (notString) return `参数错误（字段 ${notString}：字符串格式错误）`
  const notInt = INTEGER_FIELDS.find((key) => key in b && !Number.isInteger(b[key]))
  if (notInt) return `参数错误（字段 ${notInt}：Not a valid integer.）`
  return badBodyType(b)
}

/** 与真实平台一致：更新已上架或未通过的组件后进入待提交审核（init）状态。 */
const statusAfterSave = (status: unknown): unknown =>
  status === 'online' || status === 'reject' ? 'init' : status

function save(state: State, id: string | null, body: unknown) {
  const b = asRecord(body)
  const name = readString(b['item_name']).trim()
  if (!name) return reject('params error', '请输入名称')
  const unknown = NOT_ACCEPTED.find((key) => key in b)
  if (unknown) return reject('params error', `参数错误（字段 ${unknown}：Unknown field.）`)
  const bad = badField(b)
  if (bad) return reject('params error', bad)
  const clash = [...state.items.entries()].some(
    ([key, item]) => key !== id && readString(item['item_name']).trim() === name
  )
  if (clash) return reject('fail', '已有重名模组')
  if (b['is_check_apply'] === true && !state.saveQueuePrompted) {
    state.saveQueuePrompted = true
    return { item_id: id ?? '', need_check_apply: true, queue_length: 30 }
  }
  const itemId = id ?? `1000000002${String((state.seq += 1)).padStart(2, '0')}`
  const previous = state.items.get(itemId) ?? { status: 'init', online_time: '' }
  const next = stored({ ...previous, ...b })
  next['status'] = statusAfterSave(next['status'])
  if (b['tags'] === undefined) next['tags'] = previous['tags']
  delete next['is_check_apply']
  state.items.set(itemId, { ...next, item_id: itemId })
  state.onSaved({ ...next, item_id: itemId })
  return { item_id: itemId, need_check_apply: false, queue_length: 0 }
}

function guideRoutes(state: State): DemoRoute[] {
  return [
    {
      method: 'GET',
      path: getItemGuide.path(':item', ':guide'),
      handle: ({ params }) =>
        state.guides.get(params['guide'] ?? '') ?? reject('not_found', '攻略不存在')
    },
    {
      method: 'POST',
      path: postItemGuide.path(':action', ':item'),
      handle: ({ params, body }) => {
        const item = state.items.get(params['item'] ?? '')
        if (!item) return reject('not_found', '组件不存在')
        const b = asRecord(body)
        const list = asArray(item['guide_list']).map(asRecord)
        const action = params['action']
        if (action === 'remove') {
          item['guide_list'] = list.filter((g) => g['guide_id'] !== b['guide_id'])
          return { status: 'ok' }
        }
        const guideId = action === 'create' ? `g${(state.seq += 1)}` : readString(b['guide_id'])
        const entry = { title: readString(b['title']), content: readString(b['content']) }
        state.guides.set(guideId, entry)
        const others = list.filter((g) => g['guide_id'] !== guideId)
        item['guide_list'] = [
          ...others,
          { guide_id: guideId, status: 'reviewing', title: entry.title }
        ]
        return { guide_id: guideId, status: 'ok' }
      }
    }
  ]
}

function itemRoutes(state: State): DemoRoute[] {
  return [
    {
      method: 'GET',
      path: getCategory.path('pe', ':id'),
      handle: ({ params }) =>
        // 不是编辑页的演示组件时交给其他领域（上架管理、周末秒杀共用这个路径）
        state.items.get(params['id'] ?? '') ?? pass()
    },
    {
      method: 'POST',
      path: postCategory.path('pe', undefined),
      handle: ({ body }) => save(state, null, body)
    },
    {
      method: 'POST',
      path: postCategory.path('pe', ':id'),
      handle: ({ params, body }) => save(state, params['id'] ?? '', body)
    },
    {
      method: 'PUT',
      path: changeItemStatus.path('pe', ':id', 'apply_review'),
      handle: ({ params, body }) => {
        const item = state.items.get(params['id'] ?? '')
        if (!item) return reject('not_found', '组件不存在')
        if (asRecord(body)['is_check_apply'] === false && !state.reviewQueuePrompted) {
          state.reviewQueuePrompted = true
          return { need_check_apply: true, queue_length: 30 }
        }
        item['status'] = 'reviewing'
        return { need_check_apply: false, queue_length: 0 }
      }
    }
  ]
}

function searchRoutes(): DemoRoute[] {
  return [
    { method: 'GET', path: getPETagList.path(), handle: () => ({ tag_list: DEMO_TAGS }) },
    { method: 'GET', path: getOfficialLinkage.path(), handle: () => ({ data: DEMO_JOINT }) },
    // 目录里的路径带尾随空格，请求地址里没有
    {
      method: 'GET',
      path: getAchievementPermission.path().trim(),
      handle: () => ({ permit: true })
    },
    {
      method: 'GET',
      path: getCollectionList.path(),
      handle: ({ query }) => {
        const key = query.get('fuzzy_key') ?? ''
        const data = DEMO_COLLECTIONS.filter((c) => c.name.includes(key))
        return { data, count: data.length }
      }
    }
  ]
}

/** 手机版组件的新建与编辑的演示数据；联动列表要排在详情之前，二者路径同形。 */
export function editorDemoRoutes(onSaved: (item: DemoItem) => void = () => {}): DemoRoute[] {
  const state: State = {
    items: seedItems(),
    onSaved,
    guides: new Map(Object.entries(DEMO_GUIDES)),
    seq: 0,
    saveQueuePrompted: false,
    reviewQueuePrompted: false
  }
  return [...searchRoutes(), ...itemRoutes(state), ...guideRoutes(state)]
}
