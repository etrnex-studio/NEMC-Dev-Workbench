/** MCP 服务的界面文本（简体中文，源语言）：MCP 服务页与调用确认弹窗。 */
import toolNames from './mcp-tools.zh-CN'

export default {
  server: {
    title: 'MCP 服务',
    help: '让 Agent 通过 MCP 使用工作台的功能。本地项目、测试存档与运行中游戏的调试、开发者平台的数据，以及在线检索开发文档。\n服务只监听本机，Agent 使用期间工作台需要保持打开。',
    states: { running: '运行中', stopped: '未启用', error: '启动失败' },
    enable: '启用 MCP 服务',
    url: '地址',
    port: '端口',
    applyPort: '应用',
    portSaved: '端口已更新；已写入的 Agent 配置需要更新',
    token: '访问令牌',
    tokenSaved: '已加密保存',
    tokenHint: '令牌只保存在本机，只写进 Agent 的配置文件或经“复制连接配置”交出，界面上不显示。',
    copy: '复制连接配置',
    copyAs: {
      http: 'HTTP（大多数 Agent）',
      stdio: 'stdio（只支持本地命令的 Agent）'
    },
    copied: '连接配置（含令牌）已复制到剪贴板',
    rotate: '更换令牌',
    rotateConfirm: '更换后旧令牌立即失效，已连接的 Agent 会断开，已写入的 Agent 配置需要重新写入。',
    rotated: '已更换令牌',
    clients: '连接过的 Agent',
    noClients: '还没有',
    unnamed: '未知的客户端',
    calls: '调用 {n} 次',
    connected: '已连接',
    idle: '最近活动 {time}'
  },
  calls: {
    title: '最近的调用',
    help: '本次运行中 Agent 的工具调用（最多 50 条）',
    summary: '{n} 次 · 最近：{tool}（{time}）',
    empty: '还没有调用。',
    ms: '{ms} ms',
    outcomes: {
      ok: '成功',
      failed: '失败',
      invalid: '参数不对',
      disabled: '已停用',
      denied: '已拒绝',
      timeout: '确认超时',
      busy: '排队过多',
      accountChanged: '账号已切换'
    }
  },
  agents: {
    title: '写入 Agent 配置',
    help: '把本服务的地址与令牌写进 Agent 的用户级配置，写入后在 Agent 中新开会话或重新加载 MCP。\n只支持 stdio 的 Agent 需要使用桥接：由桥接程序转发到正在运行的工作台；工作台未运行时不会显示可用工具。\n其他客户端可以复制连接配置后手动添加。',
    summary: '已写入 {installed} · 检测到 {detected} / {total}',
    outdatedCount: '{n} 个需要更新',
    status: { installed: '已写入', outdated: '需要更新', absent: '未写入' },
    notDetected: '未检测到',
    bridge: '经工作台桥接',
    notDetectedHint: '没有在这台电脑上找到它的配置目录',
    install: '写入',
    update: '更新',
    remove: '移除',
    installed: '已写入 {name} 的配置',
    removed: '已从 {name} 的配置中移除'
  },
  tools: {
    title: '工具与权限',
    help: '允许：直接执行；询问：每次在工作台弹窗确认；停用：Agent 看不到这个工具。平台写入与高风险受限工具默认只能询问或停用，开启“强制解禁权限”后可解锁全部限制。\n修改立即生效，已连接的 Agent 会收到工具列表的变化。',
    reset: '恢复默认',
    resetConfirm: '把全部工具的权限恢复为默认值。',
    summary: '{total} 个工具 · 允许 {allow} · 询问 {ask} · 停用 {deny}',
    mixed: '各不相同',
    allowLocked: '高风险受限工具默认不能直接执行，开启“强制解禁权限”后可解锁',
    expand: '展开',
    collapse: '收起'
  },
  unrestricted: {
    title: '强制解禁权限',
    desc: '解除所有受限工具的权限锁定，并且不再弹出主界面确认框（所有未停用工具直接执行）。',
    activeTag: '已解禁',
    banner:
      '强制解禁权限已开启：所有高风险工具的“允许”选项均已解锁，且调用未停用工具时不再弹出主界面确认框。请确认你完全信任当前连接的 Agent，所有操作风险由你自行承担。',
    dialogTitle: '开启强制解禁权限',
    alertTitle: '高风险操作确认',
    alertBody:
      '开启后工作台将关闭所有 MCP 调用的二次保护，由此造成的全部后果与风险由用户自行承担。',
    pointUnlock:
      '解除所有受限工具（平台发布/提审/上架/推广、MCDK CLI 透传、删除项目与 Git 推送等）的“允许”锁定。',
    pointNoPopup: '主界面不再弹出任何 MCP 调用确认框，所有未停用的工具均会被 Agent 直接执行。',
    pointUserRisk:
      '账号安全、线上组件状态、推广提交及本地文件修改风险均由用户自行承担，随时可在此关闭恢复保护。',
    confirm: '我已知晓风险并强制解禁',
    confirmLocked: '请阅读风险提示（{seconds}s）',
    enabledToast: '已开启强制解禁权限',
    disabledToast: '已关闭强制解禁权限，受限工具已恢复保护'
  },
  groups: {
    workbench: '工作台',
    projects: '项目',
    testing: '开发测试',
    platform: '开发者平台',
    data: '数据与收益',
    docs: '开发文档'
  },
  risks: { read: '只读', local: '本机测试', write: '修改本地', platform: '写入平台' },
  permissions: { allow: '允许', ask: '询问', deny: '停用' },
  toolNames,
  args: {
    projectId: '项目',
    dependencyProjectId: '前置项目',
    saveId: '测试存档',
    snapshotId: '快照',
    feedbackId: '反馈',
    commentId: '评论',
    messageIds: '消息',
    content: '内容',
    code: '代码',
    side: '执行端',
    name: '名称',
    description: '描述',
    tags: '标签',
    version: '版本',
    packs: '包',
    url: '地址',
    source: '来源',
    preset: '预设',
    componentId: '组件',
    itemId: '组件',
    itemIds: '组件',
    from: '开始',
    to: '结束',
    tab: '类别',
    kind: '类别',
    metrics: '指标',
    settlementId: '结算记录'
  },
  approval: {
    title: 'Agent 请求执行操作',
    lead: '{client} 请求调用“{tool}”',
    unknownClient: '一个 Agent',
    account: '以开发者账号“{name}”执行',
    args: '参数',
    noArgs: '没有参数',
    countdown: '{seconds} 秒后自动拒绝',
    queued: '还有 {n} 个调用等待确认',
    allow: '允许这一次',
    deny: '拒绝'
  }
}
