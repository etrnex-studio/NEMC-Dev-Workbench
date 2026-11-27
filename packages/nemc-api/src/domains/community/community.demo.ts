/** 玩家反馈、系统消息、问题反馈与广场的演示数据；文案与图片均为虚构。 */
import type { DemoRoute } from '../../demo/demo-router'
import {
  getNewIssues,
  getRedSpotCnt,
  getShowDataAnalysis,
  getSquareAnalysis,
  getSquareData,
  getSquareNews,
  showNewIssues
} from '../../endpoints/endpoints.gen'
import { feedbackDemoRoutes } from './feedback.demo'
import { mailDemoRoutes } from './mail.demo'

/** 演示横幅：纯色块加文字的 SVG。 */
const banner = (label: string, fill: string): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400"><rect width="1200" height="400" fill="${fill}"/>` +
      `<text x="80" y="220" font-family="sans-serif" font-size="72" font-weight="700" fill="#fff">${label}</text></svg>`
  )}`

const SQUARE_CONTENT = {
  data: {
    tips: [],
    banner: [
      {
        content_pic: banner('冬季创作活动', '#2f6db5'),
        jump_target: 'https://example.invalid/act'
      },
      {
        content_pic: banner('作品活动：方块建筑赛', '#4f7a3a'),
        jump_target: 'https://example.invalid/#/activity?module_activity=demo-activity-1'
      },
      { content_pic: banner('新手开发者指南', '#8a5a2b'), jump_target: '#/work' }
    ],
    popup_window: [
      {
        content_pic: banner('限时扶持计划', '#6b4fa3'),
        jump_target: 'https://example.invalid/plan'
      }
    ]
  }
}

const NEWS = [
  '冬季创作活动开启报名',
  '资源审核规范调整说明',
  '开发者平台服务协议更新',
  '数据分析新增导出功能',
  '十月优秀作品公示'
].map((title, i) => ({ title, link: `https://example.invalid/news/${i + 1}`, type: '' }))

const ANALYSIS = {
  this_month_diamond: 12_860,
  month_diamond_diff: 1_240,
  last_month_diamond: 11_620,
  yesterday_diamond: 420,
  day_diamond_diff: 0,
  days_14_average_diamond: 420,
  this_month_download: 30_412,
  month_download_diff: -1_906,
  last_month_download: 32_318,
  yesterday_download: 968,
  day_download_diff: 53,
  days_14_average_download: 915
}

const question = (id: string, name: string, content: string) => ({ id, name, content })

const ISSUES = [
  {
    id: 'c1',
    key: 'c1',
    name: '上架与审核',
    children: [
      question('q1', '资源审核一般需要多久？', '<p>一般在 3 个工作日内完成，节假日顺延。</p>'),
      question(
        'q2',
        '审核未通过后怎么修改？',
        '<p>在上架管理中找到对应资源，按退回原因修改后重新提交审核。</p>'
      ),
      question(
        'q3',
        '可以定时上架吗？',
        '<p>审核通过后可以设置定时上架，详见 https://example.invalid/help/schedule 。</p>'
      )
    ]
  },
  {
    id: 'c2',
    key: 'c2',
    name: '收益与结算',
    children: [
      question('q4', '收益什么时候结算？', '<p>每月 15 日前结算上月收益。</p>'),
      question('q5', '钻石收益如何换算？', '<p>请参考收益管理页面中的说明。</p>')
    ]
  },
  {
    id: 'c3',
    key: 'c3',
    name: '开发工具',
    children: [
      question(
        'q6',
        '上传资源包失败怎么办？',
        '<p>请先确认资源包不超过大小上限，再检查网络后重试。</p><p>仍然失败时可以点击下方的“反馈其他问题”。</p>'
      )
    ]
  }
]

function squareRoutes(): DemoRoute[] {
  return [
    { method: 'GET', path: getSquareData.path(), handle: () => SQUARE_CONTENT },
    {
      method: 'GET',
      path: getSquareNews.path(),
      handle: () => ({ count: NEWS.length, data: NEWS })
    },
    { method: 'GET', path: getSquareAnalysis.path(), handle: () => ANALYSIS },
    {
      method: 'GET',
      path: getShowDataAnalysis.path(),
      handle: () => ({
        is_show: { square_show: true, data_aggregation_show: true, data_analysis_show: true }
      })
    },
    {
      method: 'GET',
      path: getRedSpotCnt.path(),
      handle: () => ({
        CREDIT_POINT_CONFIG_VERSION: 3,
        CREDIT_POINT_PAGE_VIEW: 2,
        unread_pe_review_activity_count: 1,
        WISHLIST_ANALYSIS_TAB: 1
      })
    },
    { method: 'GET', path: showNewIssues.path(), handle: () => ({ show_new_version: true }) },
    { method: 'GET', path: getNewIssues.path(), handle: () => ({ data: ISSUES }) }
  ]
}

export function communityDemoRoutes(): DemoRoute[] {
  return [...feedbackDemoRoutes(), ...mailDemoRoutes(), ...squareRoutes()]
}
