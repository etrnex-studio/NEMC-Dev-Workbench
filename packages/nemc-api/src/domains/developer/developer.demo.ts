import type { DemoRoute } from '../../demo/demo-router'
import {
  getContributionRank,
  getNewLevelSetting,
  getOwnLevel,
  getRedSpotCnt,
  getRuleBreak,
  readSportRemove
} from '../../endpoints/endpoints.gen'
import { asRecord, readNumber } from '../../mapping/read'
import { demoAvatar, membersDemo } from './members.demo'

const CLASS_NAMES = ['新手开发者', '进阶开发者', '资深开发者', '精英开发者', '传奇开发者']
const CEILINGS: readonly (readonly number[])[] = [
  [100, 300, 600, 1000],
  [1500, 2200, 3000, 4000],
  [5500, 7000, 9000, 12_000],
  [16_000, 21_000, 27_000, 35_000],
  [45_000, 60_000, 80_000, 105_000, 140_000, 180_000, 230_000, 290_000, 360_000, 450_000, 560_000]
]

/** 演示用的 items/mc_consts/ developer_class：第 1–4 阶各 4 级，第 5 阶 11 级。 */
export const DEVELOPER_DEMO_CLASSES = CEILINGS.flatMap((ceilings, c) =>
  ceilings.map((exp, l) => ({
    class: c + 1,
    level: l + 1,
    class_name: CLASS_NAMES[c] ?? '',
    exp_ceiling: exp
  }))
)

const TITLES = {
  1: { name: '一览众山小', description: '本月能力贡献位列前 1%，是社区里最耀眼的创作者。' },
  2: { name: '起飞时刻', description: '本月能力贡献位列前 10%，作品表现亮眼，继续保持。' },
  3: { name: '奋斗老铁', description: '本月保持稳定产出，离下一档只差一点点。' },
  4: { name: '闲鱼潜水', description: '本月贡献较少，期待你的新作品。' },
  5: { name: '躺平的村民', description: '本月暂未产生能力贡献，动起来吧。' }
}

/** 演示用的运营配置（setting/common/?name=…），键名与平台一致，文案为虚构。 */
export const DEVELOPER_DEMO_SETTINGS: Readonly<Record<string, Record<string, unknown>>> = {
  grade_config: {
    base_grade_rule:
      '<p>开发者等级分为五阶，每阶包含若干级。</p><p>上架作品、更新作品与玩家好评都会获得经验，累计达到门槛后自动升级。</p><p>每阶最后一级需要完成升阶任务才能进入下一阶。</p>',
    monthly_capacity_contribution: JSON.stringify(TITLES),
    monthly_capacity_contribution_rule:
      '<p>能力贡献指数按上月作品的销量、好评与更新情况综合计算，每月月初更新。</p><p>排行榜只展示前 10 名。</p>',
    credit_score:
      '<p>信用分满分 12 分，违反平台规范会按违规级别扣分。</p><p>违规记录过期后分数自动恢复；对扣分有异议可以提交申诉。</p>'
  },
  member_Config: {
    member_headText:
      '<p>协作成员可以与你共同开发、测试作品。对方在开发者平台确认邀请后生效，最多可添加 50 位。</p>',
    member_authority:
      '<p>开启协作开发权限后，该成员可以在开发工具中编辑你的作品工程。请只授权给信任的成员。</p>',
    auth_notice_text: '确认向该成员发起实名认证？对方会收到实名认证提醒。',
    auth_final_text: '请提醒成员在{{时间}}前完成实名认证，逾期将暂停其协作权限。',
    auth_final_time: '2026年12月31日',
    auth_switch: '1',
    addMember:
      '<p>1. 添加成员后，对方需要在开发者平台确认邀请。</p><p>2. 核心成员可以使用同一通行证下的游戏账号参与测试。</p><p>3. 协作开发权限与测试版启动器登录权限需要分别设置。</p>'
  },
  client_common_switch: { dev_sub_account_permission_enable: '1' }
}

const OWN_LEVEL = {
  nickname: '演示开发者',
  current_class: 3,
  current_level: 2,
  total_exp: 6400,
  exp_floor: 5500,
  exp_ceiling: 7000,
  next_class_name: '精英开发者',
  upgrade_class_achieve: false,
  upgrade_class_condition: '<p>累计上架 3 个作品，且<b>近 90 天</b>内没有生效中的违规记录。</p>',
  contribution_class: 2,
  contribution_rank: 7,
  contribution_score: 86.4,
  contribution_month: '2026-10',
  netgame_show_enable: false,
  contribution_netgame_class: -1,
  contribution_netgame_rank: 0,
  contribution_netgame_score: 0,
  credit_score: 10
}

const RANK: readonly [string, number][] = [
  ['星辰工坊', 98.6],
  ['方块诗人', 95.2],
  ['红石研究所', 93.8],
  ['像素山谷', 90.1],
  ['末地旅团', 88.7],
  ['苦力怕快递', 87.9],
  [OWN_LEVEL.nickname, OWN_LEVEL.contribution_score],
  ['云端建筑师', 84],
  ['村庄设计局', 82.5],
  ['海晶灯塔', 80.3]
]

type RuleBreakSeed = readonly [string, string, string, 'active' | 'expire']

const RULE_BREAKS = (
  [
    ['2026-11-12', 'B级违规', '<p>作品简介中包含<b>与实际内容不符</b>的宣传语。</p>', 'active'],
    ['2026-10-28', 'C级违规', '更新日志与实际更新内容不一致。', 'active'],
    ['2026-09-03', 'C级违规', '<p>作品截图使用了其他作品的画面。</p>', 'expire'],
    ['2026-07-19', 'B级违规', '在评论区引导玩家给出好评。', 'expire'],
    ['2026-06-02', 'C级违规', '<p>作品标签与玩法不符。</p>', 'expire'],
    ['2026-04-25', 'A级违规', '<p>作品中包含<b>未经授权</b>的第三方素材。</p>', 'expire'],
    ['2026-03-11', 'C级违规', '作品名称包含无关关键词。', 'expire'],
    ['2026-01-30', 'C级违规', '<p>作品封面文字过多，影响识别。</p>', 'expire'],
    ['2025-12-08', 'B级违规', '短时间内重复提交相同内容。', 'expire'],
    ['2025-10-21', 'C级违规', '<p>作品简介含有外部联系方式。</p>', 'expire'],
    ['2025-08-15', 'C级违规', '版本说明缺失。', 'expire'],
    ['2025-06-04', 'B级违规', '<p>作品价格与宣传不一致。</p>', 'expire'],
    ['2025-03-27', 'C级违规', '作品分类选择错误。', 'expire']
  ] satisfies readonly RuleBreakSeed[]
).map(([date, level, description, status]) => ({
  date,
  rule_break_class: level,
  rule_break_description: description,
  status
}))

function levelRoutes(): DemoRoute[] {
  return [
    { method: 'GET', path: getOwnLevel.path(), handle: () => OWN_LEVEL },
    {
      method: 'GET',
      path: getNewLevelSetting.path(),
      handle: () => ({
        new_level_show_page: true,
        new_level_tutorial_url: 'https://example.invalid/level'
      })
    },
    {
      method: 'GET',
      path: getContributionRank.path(),
      handle: () => ({
        count: RANK.length,
        data: RANK.map(([nickname, score], i) => ({
          rank: i + 1,
          nickname,
          // 部分开发者没有头像，界面显示昵称首字
          head_img: i % 3 === 2 ? '' : demoAvatar(i),
          contribution_score: score
        }))
      })
    }
  ]
}

function creditRoutes(): DemoRoute[] {
  const spots = { CREDIT_POINT_CONFIG_VERSION: 3, CREDIT_POINT_PAGE_VIEW: 2 }
  return [
    {
      method: 'GET',
      path: getRuleBreak.path(),
      handle: ({ query }) => {
        const start = readNumber(query.get('start'))
        const span = readNumber(query.get('span'), 10)
        return { count: RULE_BREAKS.length, data: RULE_BREAKS.slice(start, start + span) }
      }
    },
    { method: 'GET', path: getRedSpotCnt.path(), handle: () => ({ ...spots }) },
    {
      method: 'POST',
      path: readSportRemove.path(),
      handle: ({ body }) => {
        spots.CREDIT_POINT_PAGE_VIEW = readNumber(
          asRecord(body)['num'],
          spots.CREDIT_POINT_PAGE_VIEW
        )
        return {}
      }
    }
  ]
}

/**
 * 开发者中心的演示平台。users/me 的 is_core 由 userInfo 合并；
 * items/mc_consts/ 与 setting/common/ 由站点配置的演示应答，数据见上方两个常量。
 */
export function developerDemo(): {
  readonly routes: DemoRoute[]
  readonly userInfo: () => Record<string, unknown>
} {
  const members = membersDemo()
  return {
    routes: [...levelRoutes(), ...creditRoutes(), ...members.routes],
    userInfo: members.userInfo
  }
}
