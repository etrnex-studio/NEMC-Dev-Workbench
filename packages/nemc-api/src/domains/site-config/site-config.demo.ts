import type { DemoRoute } from '../../demo/demo-router'
import { getMcConstants, getTutorial } from '../../endpoints/endpoints.gen'
import { COUPONS_DEMO_SETTINGS } from '../coupons/coupons.demo'
import { DEVELOPER_DEMO_CLASSES, DEVELOPER_DEMO_SETTINGS } from '../developer/developer.demo'
import { INCOME_DEMO_SETTINGS } from '../income/income.demo'
import { EDITOR_DEMO_CONSTS, editorDemoSettings } from '../editor/editor-records.demo'
import { LISTING_DEMO_SETTINGS } from '../listing/listing-settings.demo'
import {
  RESOURCES_DEMO_CONSTS,
  RESOURCES_DEMO_SETTINGS
} from '../resources/resources-settings.demo'

/** 演示用的运营配置，键名与平台一致，文案为虚构。 */
const SETTINGS: Readonly<Record<string, Record<string, unknown>>> = {
  activity_config: {
    auction_deposit_tip: '竞拍结束后可以申请退回保证金。',
    auction_condition: '开发者能力贡献值达到 3 级后可以参与竞拍。'
  },
  promotion_banner_instruction: {
    apply_tip: '你在本推广周期已经申请过{{position}}推广位，继续申请会降低成功率。',
    resource_tips: '<p>只能选择已上架的作品。</p>',
    instruction: '演示说明：周更新内容会影响审核排序。',
    link: '',
    pc_hotItem_tip: '近期推荐每两周为一期，只能推荐电脑版网络游戏。'
  },
  promotion_screen_setting: { open_timestamp: 1_700_000_000 },
  resource_option_text: {
    hotItem_newServer: '<p>新服：近两周内开服的网络游戏。</p>',
    hotItem_recent: '<p>近期活动/更新：展示周内有活动或版本更新的网络游戏。</p>',
    hotItem_prevImg_tip: '<p>近期推荐使用作品封面展示，无需上传素材。</p>'
  },
  collection_setting: { resource_combine_pack_tab_show_switch: '1' },
  client_common_switch: {
    square_new_data_desc: '<p>演示数据：每日 10 点前更新前一日的数据。</p>',
    data_analysis_desc: '<p>演示说明：数据分析按自然日统计，次日更新。</p>',
    dev_feedback_desc: '<p>演示说明：玩家通过游戏内反馈入口提交的问题会出现在这里。</p>',
    dev_refund_desc: '<p>演示说明：玩家申请退款时填写的原因与备注。</p>',
    dev_comment_desc: '<p>演示说明：玩家在资源详情页发表的评论，可以回复。</p>'
  },
  square_instruction: {
    publish_desc: JSON.stringify({
      desc: '发布前请先阅读开发者指南',
      link: 'https://mc.163.com/dev/guide.html'
    }),
    product_list_desc: '<p>榜单每日更新一次。</p>',
    moreNews: JSON.stringify({ desc: '更多', link: 'https://mc.163.com/dev/' })
  },
  navigate_instruction: {
    qq_group_link: 'https://mc.163.com/dev/',
    bilibili_link: 'https://mc.163.com/dev/',
    wechat_qrcode: ''
  },
  resource_upload_instruction: {
    vedio_desc:
      '<p>演示说明：视频需为 mp4（H.264），画面 16:9，时长不超过 90 秒，大小不超过 50MB。</p>'
  },
  promotion_banner_positions_text: Object.fromEntries(
    ['1', '2', '3', '4', '6', '7', '8', '9', '11', '13', '14', '15', '16'].map((id) => [
      id,
      JSON.stringify({
        apply_instruction: '演示说明：申请通过审核后，将在对应推广周期展示一周。',
        deposit_instruction: '演示说明：参与竞拍需要先缴纳竞拍保证金，竞拍结束后可以申请退回。'
      })
    ])
  )
}

export function siteConfigDemoRoutes(): DemoRoute[] {
  return [
    {
      method: 'GET',
      // 配置名在查询参数 name 中
      path: 'setting/common/',
      handle: ({ query }) => {
        const name = query.get('name') ?? ''
        // 各功能区的演示配置可能同名（例如 resource_option_text），按键合并
        const sources: readonly Readonly<Record<string, object>>[] = [
          SETTINGS,
          DEVELOPER_DEMO_SETTINGS,
          INCOME_DEMO_SETTINGS,
          LISTING_DEMO_SETTINGS,
          RESOURCES_DEMO_SETTINGS,
          COUPONS_DEMO_SETTINGS,
          editorDemoSettings()
        ]
        const setting: Record<string, unknown> = {}
        for (const source of sources) Object.assign(setting, source[name])
        return { setting }
      }
    },
    { method: 'GET', path: getTutorial.path(), handle: () => ({ url: '' }) },
    {
      method: 'GET',
      path: getMcConstants.path(),
      handle: () => {
        const { pc_charge_type: pc, ...persona } = RESOURCES_DEMO_CONSTS
        return {
          ...EDITOR_DEMO_CONSTS,
          ...persona,
          charge_type: { ...EDITOR_DEMO_CONSTS.charge_type, pc },
          developer_class: DEVELOPER_DEMO_CLASSES
        }
      }
    }
  ]
}
