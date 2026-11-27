/** 系统消息的演示初始数据：五种类型、已读与未读、未读重要通知、带反馈占位符与附件的问题反馈邮件。 */
export interface DemoMail {
  _id: string
  title: string
  time: string
  have_read: boolean
  mail_type: string
  detail: string
  extra_list: { file_url: string; file_name: string }[]
  feedback_id: string
}

const pad = (n: number): string => String(n).padStart(2, '0')

/** 若干分钟前的本地时间，格式 YYYY-MM-DD HH:mm:ss。 */
function minutesAgo(minutes: number): string {
  const d = new Date(Date.now() - minutes * 60_000)
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  )
}

const HOUR = 60
const DAY = 24 * HOUR

const FEEDBACK_BODY =
  '<p>你好，你提交的反馈已有官方回复：</p><p>上传失败的问题已在服务端修复，请重新尝试上传。' +
  '如仍有问题，可参考 https://example.invalid/help/upload 中的说明。</p>' +
  '<p>{history_communicate_url}</p><p>{continue_feedback_url}</p>'

/** [标题, 类型, 几分钟前, 已读, 正文]。 */
const SEEDS: readonly [string, string, number, boolean, string][] = [
  [
    '开发者平台服务协议更新',
    'important_notice',
    40,
    false,
    '<p>开发者平台服务协议已于近日更新，主要调整了收益结算周期的说明。</p>' +
      '<p>完整内容请查看 <a href="https://example.invalid/agreement">协议全文</a>。</p>'
  ],
  [
    '资源审核规范调整',
    'important_notice',
    2 * DAY,
    false,
    '<p>自下周一起，地图类资源需在简介中注明推荐游玩人数。</p><p>未注明的资源将被退回修改。</p>'
  ],
  ['你的反馈有新回复', 'issue_feedback', 5, false, FEEDBACK_BODY],
  [
    '「方块农场物语」审核通过',
    'review_notice',
    3 * HOUR,
    false,
    '<p>你提交的「方块农场物语」1.2.0 版本已审核通过，将按设定时间上架。</p>'
  ],
  [
    '「像素厨房」审核未通过',
    'review_notice',
    26 * HOUR,
    false,
    '<p>你提交的「像素厨房」0.9.1 版本审核未通过。</p><p>原因：资源截图与实际内容不符，请修改后重新提交。</p>'
  ],
  [
    '十月收益已结算',
    'income_notice',
    3 * DAY,
    true,
    '<p>十月收益已结算完成，可在收益管理中查看明细。</p>'
  ],
  [
    '服务器维护公告',
    'system_notice',
    4 * DAY,
    true,
    '<p>开发者平台将于本周四凌晨 2:00 至 6:00 进行维护，期间无法上传资源。</p>'
  ],
  [
    '新功能：作品数据导出',
    'system_notice',
    6 * DAY,
    false,
    '<p>数据分析页面现已支持导出近 90 天的作品数据。</p>'
  ],
  [
    '「天空岛生存」审核通过',
    'review_notice',
    8 * DAY,
    true,
    '<p>你提交的「天空岛生存」2.0.0 版本已审核通过。</p>'
  ],
  [
    '关于反馈“上传速度慢”的回复',
    'issue_feedback',
    10 * DAY,
    true,
    '<p>感谢你的反馈，我们已扩容上传节点。</p><p>{history_communicate_url}</p>'
  ],
  [
    '九月收益已结算',
    'income_notice',
    33 * DAY,
    true,
    '<p>九月收益已结算完成，可在收益管理中查看明细。</p>'
  ],
  [
    '开发者活动报名开启',
    'system_notice',
    40 * DAY,
    true,
    '<p>冬季创作活动报名已开启，详情见 https://example.invalid/events/winter 。</p>'
  ],
  [
    '账号安全提醒',
    'important_notice',
    45 * DAY,
    true,
    '<p>请定期检查登录设备，发现异常及时修改密码。</p>'
  ],
  [
    '「机械工坊扩展」审核通过',
    'review_notice',
    50 * DAY,
    true,
    '<p>你提交的「机械工坊扩展」1.0.0 版本已审核通过。</p>'
  ],
  [
    '八月收益已结算',
    'income_notice',
    64 * DAY,
    true,
    '<p>八月收益已结算完成，可在收益管理中查看明细。</p>'
  ]
]

const DEMO_FEEDBACK_ID = 'FB-DEMO-1001'

export function demoMails(): DemoMail[] {
  return SEEDS.map(([title, type, minutes, read, detail], i) => {
    const feedback = type === 'issue_feedback'
    return {
      _id: `demo-mail-${i + 1}`,
      title,
      time: minutesAgo(minutes),
      have_read: read,
      mail_type: type,
      detail,
      extra_list:
        feedback && !read
          ? [
              {
                file_url: 'https://example.invalid/files/upload-guide.pdf',
                file_name: '上传说明.pdf'
              }
            ]
          : [],
      feedback_id: feedback ? (read ? 'FB-DEMO-0907' : DEMO_FEEDBACK_ID) : ''
    }
  })
}

/** 演示用的反馈沟通记录（秒级时间戳）。 */
export function demoHistories(): Map<string, Record<string, unknown>[]> {
  const t = Math.floor(Date.now() / 1000)
  return new Map([
    [
      DEMO_FEEDBACK_ID,
      [
        {
          type: 'developer',
          title: 'Bug反馈',
          content: '<p>上传 200MB 的资源包时总是在 90% 处失败。</p>',
          create_time: t - 2 * 86_400,
          extra_list: []
        },
        {
          type: 'admin',
          title: '官方回复',
          content: '<p>上传失败的问题已在服务端修复，请重新尝试上传。</p>',
          create_time: t - 300,
          extra_list: [
            {
              file_url: 'https://example.invalid/files/upload-guide.pdf',
              file_name: '上传说明.pdf'
            }
          ]
        }
      ]
    ],
    [
      'FB-DEMO-0907',
      [
        {
          type: 'developer',
          title: '服务器问题',
          content: '<p>最近上传速度只有几十 KB/s。</p>',
          create_time: t - 12 * 86_400,
          extra_list: []
        },
        {
          type: 'admin',
          title: '官方回复',
          content: '<p>感谢你的反馈，我们已扩容上传节点。</p>',
          create_time: t - 10 * 86_400,
          extra_list: []
        }
      ]
    ]
  ])
}
