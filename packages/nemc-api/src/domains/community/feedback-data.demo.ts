/** 玩家反馈管理的演示初始数据：覆盖各反馈类型与回复状态、组件冲突、日志三种状态、退款原因与评论回复。 */
export type Row = Record<string, unknown> & { _id: string }

export const DAY = 86_400
const now = (): number => Math.floor(Date.now() / 1000)

const FEEDBACK_TYPES = [
  '故障问题反馈',
  '玩法建议与意见',
  '内容被侵权提醒',
  '其他',
  '组件冲突',
  '“我的山头”问题反馈',
  '性能反馈'
]

const COMMENT_TAGS: Readonly<Record<string, string>> = {
  '0': '默认类型',
  '10': '问题求助',
  '20': '模组评测',
  '30': '玩法攻略',
  '40': '建议反馈',
  '50': '其他讨论',
  '60': '组件冲突'
}

const MODS: readonly (readonly [string, string])[] = [
  ['4631001', '方块农场物语'],
  ['4631002', '像素厨房'],
  ['4631003', '天空岛生存'],
  ['4631004', '机械工坊扩展']
]
const mod = (i: number): readonly [string, string] => MODS[i % MODS.length] ?? ['', '']

/** 演示截图：纯色块加文字的 SVG，不引用任何真实素材。 */
const shot = (label: string, fill: string): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270"><rect width="480" height="270" fill="${fill}"/>` +
      `<text x="40" y="150" font-family="sans-serif" font-size="36" fill="#fff">${label}</text></svg>`
  )}`

const conflict = (types: number[], mods: string[], detail: string): string =>
  JSON.stringify({ conflict_type: types, item_list: mods.map((name) => ({ name })), detail })

/** [模组, 几天前, 类型, 内容, 昵称, 回复, 状态]；状态：again 已再次回复、forbid 禁止回复、log 日志、pics 图片数。 */
type Seed = [number, number, number, string, string, string, string]

const FEEDBACK_SEEDS: readonly Seed[] = [
  [0, 0, 0, '进入农场后，收获作物时偶尔会卡住两三秒。', '小林同学', '', 'log-pending pics-2'],
  [
    0,
    1,
    4,
    conflict([0, 2], ['像素背包', '快捷工具栏'], '打开仓库界面时按钮被另一个模组的图标挡住。'),
    '方块旅人',
    '已在新版本调整按钮位置，请更新后再试。',
    'log-ready'
  ],
  [
    1,
    2,
    1,
    '希望增加一键整理食材的功能。',
    '爱做饭的苦力怕',
    '感谢建议，下个版本会加入。',
    'again'
  ],
  [1, 3, 6, '在低配手机上打开厨房界面时帧率明显下降。', '夜行猫', '', 'log-pending pics-1'],
  [2, 4, 2, '有其他作品使用了与本作完全相同的岛屿地形。', '远山', '', 'forbid'],
  [2, 6, 5, '在“我的山头”中放置传送门后无法返回出生点。', '星河', '', 'pics-3'],
  [3, 8, 3, '说明书里的齿轮配方和实际不一致。', '咔咔', '说明书已更正。', ''],
  [3, 10, 0, '传送带在区块边界处会把物品吞掉。', '铁锈', '', 'log-ready pics-1'],
  [0, 12, 6, '同时开启光影时内存占用很高。', '青柠', '', ''],
  [
    1,
    15,
    4,
    conflict([1, 3], ['美食大全'], '和美食大全一起使用时部分菜谱消失。'),
    '面包师',
    '',
    ''
  ],
  [2, 18, 1, '希望岛屿之间能够搭桥。', '海风', '已列入计划。', 'again'],
  [3, 21, 0, '多人游戏中机器偶尔不同步。', '电工阿明', '', '']
]

export const demoLogUrl = (id: string): string => `https://example.invalid/demo-logs/${id}.zip`

function feedbackRow(seed: Seed, index: number): Row {
  const [m, days, type, content, nickname, reply, flags] = seed
  const [iid, name] = mod(m)
  const id = `demo-fb-${index + 1}`
  const pics = Number(/pics-(\d)/.exec(flags)?.[1] ?? 0)
  return {
    _id: id,
    iid,
    res_name: name,
    create_time: now() - days * DAY - index * 3600,
    type: FEEDBACK_TYPES[type] ?? '其他',
    type_code: type,
    content,
    pic_list: Array.from({ length: pics }, (_, i) =>
      shot(`截图 ${i + 1}`, i % 2 ? '#5b6b8c' : '#4f7a3a')
    ),
    commit_nickname: nickname,
    reply,
    reply_again: flags.includes('again'),
    forbid_reply: flags.includes('forbid'),
    have_log_file: flags.includes('log-'),
    feedback_log_file: flags.includes('log-ready') ? demoLogUrl(id) : ''
  }
}

export const feedbackRows = (): Row[] => FEEDBACK_SEEDS.map(feedbackRow)

const REFUND_REASONS = [
  '模组内容不符合我的预期',
  '模组bug过多，影响正常使用',
  '模组内容与宣传不符',
  '我不小心购买此模组',
  '不好玩',
  '模组游玩难度过高',
  '我的设备未达到性能要求',
  '其他（请填写给开发者的备注）'
]

/** n 天前的本地日期 YYYYMMDD。 */
export function ymd(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * DAY * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
}

const REFUND_REMARKS = [
  '',
  '买错了，想买的是另一个版本',
  '',
  '',
  '希望降低前期难度',
  '',
  '',
  '想要联机版'
]
const REFUND_NICKNAMES = ['路人甲', '方块迷', '小鹿', '阿白', '橙子', '大熊', '可可', '木木']

export function refundRows(): Row[] {
  return REFUND_REASONS.map((reason, i) => {
    const [iid, name] = mod(i)
    return {
      _id: `demo-rf-${i + 1}`,
      iid,
      res_name: name,
      platform: i % 3 === 2 ? 'pc' : 'pe',
      refund_time: ymd(i * 2),
      refund_reason: reason,
      refund_remarks: REFUND_REMARKS[i] ?? '',
      role_name: REFUND_NICKNAMES[i] ?? ''
    }
  })
}

/** [模组, 评论类型, 内容, 昵称, 开发者回复, 有日志]。 */
const COMMENT_SEEDS: readonly [number, string, string, string, string, boolean][] = [
  [0, '10', '怎么打开农场设置面板？', '雨后', '', true],
  [1, '20', '画风很可爱，菜谱也很丰富，推荐！', '咕咕', '谢谢支持，会继续更新～', false],
  [2, '30', '分享一个快速扩建岛屿的方法：先在边缘铺石砖。', '岛主', '', false],
  [3, '40', '建议给机器加一个暂停开关。', '齿轮', '好主意，已经在做了。', true],
  [0, '50', '大家都种什么作物？', '小麦', '', false],
  [1, '60', '和另一个厨房模组一起用会冲突。', '面团', '', true],
  [2, '0', '还不错。', '过客', '', false],
  [3, '10', '传送带不工作怎么办？', '新手上路', '', false]
]

export function commentRows(): Row[] {
  return COMMENT_SEEDS.map(([m, tag, text, nickname, reply, log], i) => {
    const [iid, name] = mod(m)
    return {
      _id: `demo-cm-${i + 1}`,
      iid,
      res_name: name,
      publish_time: now() - i * DAY - 1800,
      comment_tag: COMMENT_TAGS[tag] ?? tag,
      tag_code: tag,
      user_comment: text,
      stars: String(5 - (i % 3)),
      uid: String(3_000_000_000 + i * 7919),
      commented_num: reply ? 1 : 0,
      developer_reply: reply ? [{ comment: reply }] : [],
      nickname,
      have_log_file: log,
      feedback_log_file: ''
    }
  })
}
