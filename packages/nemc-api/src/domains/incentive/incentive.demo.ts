import { reject, type DemoRoute } from '../../demo/demo-router'
import {
  getIncentAcDetail,
  getIncentiveActivityList,
  getIncentiveFundConfig,
  getIncentiveHistoryList,
  getVaildItems,
  signUpActivity,
  submitActivityItem
} from '../../endpoints/endpoints.gen'
import { asArray, asRecord, readNumber, readString } from '../../mapping/read'
import {
  activitySeeds,
  DAY,
  demoArt,
  DETAIL_TEXTS,
  HISTORY,
  seconds,
  VALID_ITEMS,
  type ActivitySeed
} from './incentive-records.demo'

type Query = URLSearchParams

const pageOf = <T>(list: readonly T[], query: Query): T[] => {
  const start = readNumber(query.get('start'))
  return list.slice(start, start + readNumber(query.get('span'), 10))
}

const at = (day: number): number => seconds(Date.now() + day * DAY)

/** 网页端的标签：1–7 全部配置，结算完成（6）不显示。 */
const CONFIG = {
  notice_list: [
    {
      text: '冬季模组激励计划开放报名，提交合格模组即可参与激励结算。',
      url: 'https://mc.163.com/dev/'
    },
    { text: '激励金随当月收益发放，可在激励历史中查看每一笔变动。', url: '' }
  ],
  notice_interval: 5,
  tag_config: [
    { tag_type: 1, tag_visible: 1, tag_weight: 90 },
    { tag_type: 2, tag_visible: 1, tag_weight: 100 },
    { tag_type: 3, tag_visible: 1, tag_weight: 80 },
    { tag_type: 4, tag_visible: 1, tag_weight: 60 },
    { tag_type: 5, tag_visible: 1, tag_weight: 70 },
    { tag_type: 6, tag_visible: 0, tag_weight: 50 },
    { tag_type: 7, tag_visible: 1, tag_weight: 40 }
  ]
}

function banners() {
  return [
    { image_url: demoArt('冬季模组激励计划', '#2f6d2a', '#6cc349'), jump_target: '' },
    {
      image_url: demoArt('开发者激励金上线', '#1f4f8f', '#5b9bff'),
      jump_target: 'https://mc.163.com/dev/'
    }
  ]
}

function summary(a: ActivitySeed) {
  return {
    _id: a.id,
    activity_name: a.name,
    banner: demoArt(a.name, a.colors[0], a.colors[1]),
    is_join: a.isJoin,
    begin_at: at(a.days[0]),
    end_at: at(a.days[1]),
    tags: a.tags,
    activity_introduce: `<p>${a.name}：${a.type === 2 ? '报名后提交合格模组参与激励。' : '符合条件的作品自动参与，无需报名。'}</p>`
  }
}

function steps(a: ActivitySeed) {
  const [begin, end] = a.days
  const list = [
    { step_name: '活动开始', timestamp: Date.now() + begin * DAY },
    { step_name: '活动结束', timestamp: Date.now() + end * DAY },
    { step_name: '结算公示', timestamp: Date.now() + (end + 7) * DAY }
  ]
  if (a.signUp) list.push({ step_name: '报名开始', timestamp: Date.now() + a.signUp[0] * DAY })
  return list
}

function detail(a: ActivitySeed) {
  return {
    ...summary(a),
    activity_type: a.type,
    sign_up_begin_at: a.signUp ? at(a.signUp[0]) : 0,
    sign_up_end_at: a.signUp ? at(a.signUp[1]) : 0,
    introduce_time: a.introduceDay === null ? 0 : Date.now() + a.introduceDay * DAY,
    activity_reward_desc: DETAIL_TEXTS.reward,
    join_condition_desc: DETAIL_TEXTS.condition,
    activity_introduce: DETAIL_TEXTS.introduce,
    activity_introduce_ex: a.type === 2 ? DETAIL_TEXTS.introduceEx : '',
    activity_notice: a.introduceDay === null && a.days[1] > 0 ? '' : DETAIL_TEXTS.notice,
    activity_step_time: steps(a),
    can_join: a.canJoin,
    need_submit_item: a.submit !== null,
    submit_item_tips: a.submit ? DETAIL_TEXTS.submitTips : '',
    submit_item_max_cnt: a.submit?.max ?? 0,
    submit_item_list: a.submit?.list ?? []
  }
}

function validItems(query: Query) {
  const id = query.get('item_id') ?? ''
  const name = query.get('item_name') ?? ''
  const list = VALID_ITEMS.filter(
    ([itemId, itemName]) => itemId.includes(id) && itemName.includes(name)
  )
  return {
    count: list.length,
    item: pageOf(list, query).map(([item_id, item_name, item_price]) => ({
      item_id,
      item_name,
      item_price
    }))
  }
}

/** 报名模组：已提交的不能重复提交，超过上限时拒绝；取消只移除待审核的。 */
function changeItems(a: ActivitySeed, body: unknown) {
  if (!a.submit) return reject('fail', '该活动不需要提交模组')
  const b = asRecord(body)
  const add = asArray(b['add_item_ids']).map((v) => readString(v))
  const remove = new Set(asArray(b['del_item_ids']).map((v) => readString(v)))
  const list = a.submit.list
  if (add.length > 0) {
    if (list.some((s) => add.includes(s.item_id))) return reject('fail', '模组已提交报名')
    if (list.length + add.length > a.submit.max) return reject('fail', '报名模组数量已达上限')
    for (const itemId of add) {
      const found = VALID_ITEMS.find(([id]) => id === itemId)
      if (found)
        list.push({
          item_id: found[0],
          item_name: found[1],
          item_price: found[2],
          status: 'reviewing'
        })
    }
    return {}
  }
  a.submit.list = list.filter((s) => !(remove.has(s.item_id) && s.status === 'reviewing'))
  return {}
}

function signUp(a: ActivitySeed) {
  if (a.isJoin !== 0) return reject('fail', '已报名该活动')
  const open = a.signUp !== null && a.signUp[0] <= 0 && a.signUp[1] >= 0
  if (!open || !a.canJoin) return reject('fail', '当前不能报名该活动')
  a.isJoin = 2
  return {}
}

function historyPage(query: Query) {
  return {
    count: HISTORY.length,
    incentive_details: pageOf(HISTORY, query).map(([month, source, incentive_count, status]) => ({
      month,
      source,
      incentive_count,
      status
    }))
  }
}

/** 需要按活动 ID 找到演示活动的路由；找不到时按平台的写法拒绝。 */
function activityRoutes(activities: readonly ActivitySeed[]): DemoRoute[] {
  const withActivity =
    (fn: (a: ActivitySeed, body: unknown) => unknown) =>
    ({ params, body }: { params: Readonly<Record<string, string>>; body: unknown }) => {
      const a = activities.find((x) => x.id === params['id'])
      return a ? fn(a, body) : reject('not_found', '活动不存在')
    }
  return [
    { method: 'GET', path: getIncentAcDetail.path(':id'), handle: withActivity(detail) },
    { method: 'POST', path: signUpActivity.path(':id'), handle: withActivity(signUp) },
    { method: 'POST', path: submitActivityItem.path(':id'), handle: withActivity(changeItems) }
  ]
}

/** 活跃激励专区的演示平台；users/me 的本月激励金由 userInfo 合并。 */
export function incentiveDemo(): {
  readonly routes: DemoRoute[]
  readonly userInfo: () => Record<string, unknown>
} {
  const activities = activitySeeds()
  const routes: DemoRoute[] = [
    {
      method: 'GET',
      path: getIncentiveFundConfig.path(),
      handle: () => ({ ...CONFIG, banner_list: banners() })
    },
    {
      method: 'GET',
      path: getIncentiveActivityList.path(),
      handle: ({ query }) => {
        const tag = readNumber(query.get('tag'))
        const list = activities.filter((a) => a.tags.includes(tag))
        return { count: list.length, activity_list: pageOf(list, query).map(summary) }
      }
    },
    ...activityRoutes(activities),
    { method: 'GET', path: getVaildItems.path(':id'), handle: ({ query }) => validItems(query) },
    {
      method: 'GET',
      path: getIncentiveHistoryList.path(),
      handle: ({ query }) => historyPage(query)
    }
  ]
  return { routes, userInfo: () => ({ cur_month_incentive_fund: 128 }) }
}
