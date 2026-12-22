import { reject, type DemoRoute } from '../../demo/demo-router'
import {
  applyReviewActivity,
  cancelJoinDiscountActivity,
  getDiscountActivity,
  getDiscountActivityCandidate,
  getDiscountActivityItems,
  getModuleActivity,
  getModuleActivityDetail,
  getReviewActivity,
  gotModuleActivity,
  joinDiscountActivityItem
} from '../../endpoints/endpoints.gen'
import { asArray, asRecord, readNumber, readString } from '../../mapping/read'

type Item = Record<string, unknown> & { item_id: string; item_name: string }

const now = () => Math.floor(Date.now() / 1000)
const DAY = 86_400

const CANDIDATES: readonly Item[] = [
  {
    item_id: '4630001',
    item_name: '星露农场',
    price: 300,
    price_type: 'diamond',
    adv_obtain_num: 0
  },
  {
    item_id: '4630005',
    item_name: '海底王国',
    price: 200,
    price_type: 'diamond',
    adv_obtain_num: 3
  },
  {
    item_id: '4630006',
    item_name: '机械纪元',
    price: 120,
    price_type: 'diamond',
    adv_obtain_num: 0
  }
]

function discountActivity() {
  const t = now()
  return {
    activity_id: 'DA2026W48',
    activity_name: '冬季',
    activity_type: 1,
    begin_at: t + 3 * DAY,
    end_at: t + 10 * DAY,
    apply_end_at: t + 2 * DAY,
    activity_instruction: '<p>演示活动：报名的资源在活动期间按设置的折扣出售。</p>',
    activity_partition: [
      {
        partition_id: 'part-a',
        partition_name: '冒险精选',
        partition_rule: '<p>冒险、解谜类资源。</p>'
      },
      {
        partition_id: 'part-b',
        partition_name: '休闲精选',
        partition_rule: '<p>休闲、经营类资源。</p>'
      }
    ],
    activity_modules: [
      {
        module_id: 'mod-a',
        item_pri_type_list: [2],
        min_discount: 50,
        max_discount: 90,
        min_diamond: 100,
        min_item_first_online_time: t - 365 * DAY,
        max_item_first_online_time: t - 30 * DAY
      },
      {
        module_id: 'mod-b',
        item_pri_type_list: [1, 3],
        min_discount: 30,
        max_discount: 80,
        min_diamond: 60
      }
    ]
  }
}

interface DiscountState {
  joined: Map<string, Item[]>
  listOf: (moduleId: string) => Item[]
}

function discountReadRoutes(state: DiscountState): DemoRoute[] {
  const { listOf } = state
  return [
    { method: 'GET', path: getDiscountActivity.path(), handle: discountActivity },
    {
      method: 'GET',
      path: getDiscountActivityCandidate.path(),
      handle: ({ query }) => {
        const taken = new Set(listOf(query.get('module_id') ?? '').map((i) => i.item_id))
        return { items: CANDIDATES.filter((i) => !taken.has(i.item_id)) }
      }
    },
    {
      method: 'GET',
      path: getDiscountActivityItems.path(':module'),
      handle: ({ params }) => ({ items: listOf(params['module'] ?? '') })
    }
  ]
}

function discountWriteRoutes(state: DiscountState): DemoRoute[] {
  const { joined, listOf } = state
  return [
    {
      method: 'POST',
      path: joinDiscountActivityItem.path(),
      handle: ({ body }) => {
        const b = asRecord(body)
        const moduleId = readString(b['module_id'])
        const ids = asArray(b['item_id_list']).map((v) => readString(v))
        if (listOf(moduleId).length + ids.length > 10)
          return reject('limit', '每个活动最多只能提审10个模组')
        const added = CANDIDATES.filter((c) => ids.includes(c.item_id)).map((c) => ({
          ...c,
          discount_activity_status: 'reviewing',
          discount_activity_discount: readNumber(b['discount']),
          discount_activity_partition_id: readString(b['partition_id']),
          discount_activity_partition_status: 'reviewing'
        }))
        joined.set(moduleId, [...listOf(moduleId), ...added])
        return {}
      }
    },
    {
      method: 'POST',
      path: cancelJoinDiscountActivity.path(),
      handle: ({ body }) => {
        const id = readString(asRecord(body)['item_id'])
        for (const [key, list] of joined)
          joined.set(
            key,
            list.filter((i) => !(i.item_id === id && i['discount_activity_status'] === 'reviewing'))
          )
        return {}
      }
    }
  ]
}

function discountRoutes(): DemoRoute[] {
  const joined = new Map<string, Item[]>([
    [
      'mod-a',
      [
        {
          item_id: '4630007',
          item_name: '浮空岛屿',
          price: 500,
          discount_activity_status: 'accept',
          discount_activity_discount: 80,
          discount_activity_partition_id: 'part-a',
          discount_activity_partition_status: 'accept'
        }
      ]
    ]
  ])
  const listOf = (moduleId: string) => joined.get(moduleId) ?? []
  const state = { joined, listOf }
  return [...discountReadRoutes(state), ...discountWriteRoutes(state)]
}

/** 演示头图：纯色块加标题的 SVG，避免引用任何真实素材。 */
function demoBanner(title: string, from: string, to: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="700" height="200" viewBox="0 0 700 200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="700" height="200" fill="url(#g)"/><text x="40" y="118" font-family="sans-serif" font-size="44" font-weight="700" fill="#fff">${title}</text></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

function reviewActivities() {
  const t = now()
  return [
    {
      activity_id: 'RA1',
      activity_name: '冬日创作征集',
      banner: demoBanner('冬日创作征集', '#2f6db5', '#7fc8ff'),
      begin_at: t - 5 * DAY,
      end_at: t + 20 * DAY,
      apply_end_at: t + 10 * DAY,
      activity_instruction: '<p>征集冬季主题作品，入选作品获得首页推荐。</p>',
      outer_link_enable: false,
      outer_link: ''
    },
    {
      activity_id: 'RA2',
      activity_name: '秋季玩法大赛',
      banner: demoBanner('秋季玩法大赛', '#a5552b', '#f0b35b'),
      begin_at: t - 60 * DAY,
      end_at: t - 5 * DAY,
      apply_end_at: t - 20 * DAY,
      activity_instruction: '<p>活动已结束，结果公示中。</p>',
      outer_link_enable: false,
      outer_link: ''
    },
    {
      activity_id: 'RA3',
      activity_name: '开发者沙龙报名',
      banner: demoBanner('开发者沙龙', '#3c8527', '#6cc349'),
      begin_at: t - 2 * DAY,
      end_at: t + 30 * DAY,
      apply_end_at: t + 15 * DAY,
      activity_instruction: '<p>报名页面在外部站点。</p>',
      outer_link_enable: true,
      outer_link: 'https://example.com/'
    }
  ]
}

interface ReviewState {
  submitted: Map<string, Item[]>
  key: (p: Readonly<Record<string, string>>) => string
  onReviewList?: () => void
}

function reviewReadRoutes(state: ReviewState): DemoRoute[] {
  const { submitted, key, onReviewList } = state
  return [
    {
      method: 'GET',
      path: getReviewActivity.path(),
      handle: ({ query }) => {
        onReviewList?.()
        const list = reviewActivities()
        const start = Number(query.get('start') ?? 0)
        return {
          count: list.length,
          data: list.slice(start, start + Number(query.get('span') ?? 10))
        }
      }
    },
    {
      method: 'GET',
      path: getModuleActivityDetail.path(':id'),
      handle: ({ params }) => {
        const a = reviewActivities().find((x) => x.activity_id === params['id'])
        if (!a) return reject('not_found', '活动不存在')
        return {
          ...a,
          activity_description: a.activity_instruction,
          activity_modules: [
            {
              module_id: 'RM1',
              module_name: '单人玩法',
              module_description: '<p>单人体验为主的作品。</p>'
            },
            {
              module_id: 'RM2',
              module_name: '多人玩法',
              module_description: '<p>支持联机的作品。</p>'
            }
          ]
        }
      }
    },
    {
      method: 'GET',
      path: getModuleActivity.path(':id', ':module'),
      handle: ({ params }) => ({
        items: CANDIDATES.filter(
          (c) => !(submitted.get(key(params)) ?? []).some((s) => s.item_id === c.item_id)
        )
      })
    },
    {
      method: 'GET',
      path: gotModuleActivity.path(':id', ':module'),
      handle: ({ params }) => ({ items: submitted.get(key(params)) ?? [] })
    }
  ]
}

function reviewWriteRoutes(state: ReviewState): DemoRoute[] {
  const { submitted, key } = state
  return [
    {
      method: 'POST',
      path: applyReviewActivity.path(':id', ':module'),
      handle: ({ params, body }) => {
        const b = asRecord(body)
        const item = CANDIDATES.find((c) => c.item_id === readString(b['item_id']))
        if (!item || !readString(b['apply_intro']))
          return reject('params error', '缺少作品或作品介绍')
        submitted.set(key(params), [
          ...(submitted.get(key(params)) ?? []),
          { ...item, status: 'reviewing' }
        ])
        return {}
      }
    }
  ]
}

function reviewRoutes(onReviewList?: () => void): DemoRoute[] {
  const submitted = new Map<string, Item[]>()
  const key = (p: Readonly<Record<string, string>>) => `${p['id']}/${p['module']}`
  const state: ReviewState = { submitted, key, onReviewList }
  return [...reviewReadRoutes(state), ...reviewWriteRoutes(state)]
}

export interface ActivitiesDemoOptions {
  readonly onReviewList?: () => void
}

export function activitiesDemoRoutes(options: ActivitiesDemoOptions = {}): DemoRoute[] {
  return [...discountRoutes(), ...reviewRoutes(options.onReviewList)]
}
