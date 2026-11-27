/** 活跃激励专区的演示数据：覆盖活动详情的每种状态与报名按钮条件，全部虚构。 */

export const DAY = 86_400_000

export const seconds = (ms: number): number => Math.floor(ms / 1000)

/** 演示横幅：渐变底色加标题的 SVG，不引用任何真实素材。 */
export function demoArt(title: string, from: string, to: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="700" height="200" viewBox="0 0 700 200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="700" height="200" fill="url(#g)"/><text x="40" y="118" font-family="sans-serif" font-size="44" font-weight="700" fill="#fff">${title}</text></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

interface SubmittedSeed {
  item_id: string
  item_name: string
  item_price: number
  status: 'reviewing' | 'accept' | 'reject'
}

export interface ActivitySeed {
  readonly id: string
  readonly name: string
  readonly colors: readonly [string, string]
  /** activity_type：2 需要报名，1 自动参与。 */
  readonly type: 1 | 2
  /** 活动起止，相对今天的天数。 */
  readonly days: readonly [number, number]
  /** 报名窗口，相对今天的天数；没有时为 null。 */
  readonly signUp: readonly [number, number] | null
  isJoin: 0 | 1 | 2
  readonly canJoin: boolean
  readonly tags: readonly number[]
  /** 公示开始（相对今天的天数）；没有公示期时为 null。 */
  readonly introduceDay: number | null
  readonly submit: { readonly max: number; list: SubmittedSeed[] } | null
}

type SeedBase = Pick<ActivitySeed, 'id' | 'name' | 'colors' | 'type' | 'days'>

const seed = (
  base: SeedBase,
  patch: Partial<Omit<ActivitySeed, keyof SeedBase>> = {}
): ActivitySeed => ({
  signUp: null,
  tags: [],
  isJoin: 0,
  canJoin: true,
  introduceDay: null,
  submit: null,
  ...base,
  ...patch
})

const PURPLE = ['#4b2f8a', '#b892ff'] as const
const GREEN = ['#2f6d2a', '#6cc349'] as const
const BLUE = ['#1f4f8f', '#5b9bff'] as const
const AMBER = ['#8a5a1b', '#e3a93d'] as const
const GRAY = ['#3a3f47', '#8a919c'] as const

/** 每次调用得到一份新数据，报名与提交只改变这一份。 */
export function activitySeeds(): ActivitySeed[] {
  const current: ActivitySeed[] = [
    seed(
      { id: 'IA1', name: '冬季模组激励计划', colors: GREEN, type: 2, days: [-5, 25] },
      { submit: { max: 3, list: [] } }
    ),
    seed({ id: 'IA2', name: '新作扶持季', colors: BLUE, type: 2, days: [-3, 40] }),
    seed({ id: 'IA3', name: '春节创作激励', colors: AMBER, type: 2, days: [5, 35] }),
    seed({ id: 'IA4', name: '玩法创新挑战', colors: PURPLE, type: 2, days: [-20, 10] }),
    seed(
      { id: 'IA5', name: '高品质作品奖励', colors: BLUE, type: 2, days: [-10, 20] },
      {
        canJoin: false
      }
    ),
    seed(
      { id: 'IA6', name: '月度更新激励', colors: GREEN, type: 1, days: [-15, 15] },
      {
        isJoin: 1
      }
    ),
    seed(
      { id: 'IA7', name: '联机大厅品质激励', colors: AMBER, type: 2, days: [-30, 5] },
      {
        isJoin: 2,
        submit: {
          max: 5,
          list: [
            { item_id: 'demo-item-201', item_name: '方块工坊', item_price: 30, status: 'accept' },
            { item_id: 'demo-item-202', item_name: '红石实验室', item_price: 50, status: 'accept' },
            { item_id: 'demo-item-203', item_name: '星空小屋', item_price: 20, status: 'reviewing' }
          ]
        }
      }
    ),
    seed(
      { id: 'IA8', name: '暑期模组大赛', colors: PURPLE, type: 2, days: [-40, 3] },
      {
        introduceDay: -2
      }
    ),
    seed(
      { id: 'IA9', name: '国庆主题创作', colors: GRAY, type: 2, days: [-60, -20] },
      {
        isJoin: 2
      }
    )
  ]
  return [...withWindows(current), ...pastSeeds()]
}

/** 各活动的报名窗口（相对今天的天数），用于制造报名未开始、已结束、进行中三种情况。 */
const WINDOWS: Readonly<Record<string, readonly [number, number]>> = {
  IA1: [-2, 10],
  IA2: [3, 15],
  IA3: [6, 12],
  IA4: [-20, -5],
  IA5: [-10, 5],
  IA7: [-30, -10],
  IA8: [-40, -10],
  IA9: [-60, -45]
}

/** 标签：1 即将开始、2 最新活动、3 我参与的、5 公示中、7 往期活动。 */
const TAGS: Readonly<Record<string, readonly number[]>> = {
  IA1: [2],
  IA2: [2],
  IA3: [1],
  IA4: [2],
  IA5: [2],
  IA6: [2, 3],
  IA7: [3, 4],
  IA8: [5],
  IA9: [3, 6, 7]
}

function withWindows(list: readonly ActivitySeed[]): ActivitySeed[] {
  return list.map((a) => ({ ...a, signUp: WINDOWS[a.id] ?? null, tags: TAGS[a.id] ?? [] }))
}

const PAST_NAMES = [
  '秋收主题创作',
  '中秋联机活动',
  '开学季模组征集',
  '夏日清凉地图',
  '端午创意大赛',
  '五一假期激励',
  '春季新人扶持',
  '元宵灯会创作',
  '年度精品回顾',
  '冬至主题征集',
  '万圣节小游戏'
]

function pastSeeds(): ActivitySeed[] {
  return PAST_NAMES.map((name, i) =>
    seed(
      { id: `IP${i + 1}`, name, colors: GRAY, type: 2, days: [-90 - i * 30, -70 - i * 30] },
      { signUp: [-90 - i * 30, -80 - i * 30], tags: [7], isJoin: i % 3 === 0 ? 2 : 0 }
    )
  )
}

/** 当前账号可报名的模组（getVaildItems）。 */
export const VALID_ITEMS: readonly (readonly [string, string, number])[] = [
  ['demo-item-201', '方块工坊', 30],
  ['demo-item-202', '红石实验室', 50],
  ['demo-item-203', '星空小屋', 20],
  ['demo-item-204', '末地远征', 80],
  ['demo-item-205', '像素花园', 15],
  ['demo-item-206', '村庄建造师', 40],
  ['demo-item-207', '海底神殿探险', 60],
  ['demo-item-208', '空岛生存', 25],
  ['demo-item-209', '机械动力扩展', 70],
  ['demo-item-210', '古风建筑包', 35],
  ['demo-item-211', '矿洞迷城', 45],
  ['demo-item-212', '冰雪王国', 55]
]

/** 激励历史：月份、来源、变动金额、结算状态。 */
export const HISTORY: readonly (readonly [string, string, number, number])[] = [
  ['2026-11', '月度更新激励', 128, 0],
  ['2026-11', '联机大厅品质激励', 260, 1],
  ['2026-10', '月度更新激励', 96, 2],
  ['2026-10', '违规扣除', -20, 2],
  ['2026-10', '国庆主题创作', 300, 2],
  ['2026-09', '月度更新激励', 88, 2],
  ['2026-09', '开学季模组征集', 150, 3],
  ['2026-08', '月度更新激励', 102, 2],
  ['2026-08', '夏日清凉地图', 200, 2],
  ['2026-07', '月度更新激励', 76, 2],
  ['2026-07', '端午创意大赛', 120, 2],
  ['2026-06', '月度更新激励', 64, 2],
  ['2026-05', '五一假期激励', 180, 2],
  ['2026-04', '春季新人扶持', 50, 2]
]

/** 活动详情的说明文字（HTML，主进程转成纯文本）。 */
export const DETAIL_TEXTS = {
  reward: '<p>活动期间每个合格作品奖励<b>激励金 100 元</b>，按作品销量阶梯追加。</p>',
  condition: '<p>开发者等级达到第二阶，且近 90 天内没有生效中的违规记录。</p>',
  introduce:
    '<p>本活动面向手机版模组作品。</p><p>报名后在活动期间提交符合条件的模组，审核通过即参与激励结算。</p>',
  introduceEx: '<p>激励金在活动结算后随当月收益发放，可在“激励历史”中查看。</p>',
  notice:
    '<p>获奖名单：方块工坊、红石实验室、星空小屋。</p><p>公示期 7 天，如有异议请联系平台。</p>',
  submitTips: '<p>提交的模组需已上架且为钻石付费模组；每个活动最多提交上限内的模组数量。</p>'
} as const
