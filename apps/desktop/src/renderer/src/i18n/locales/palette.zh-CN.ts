/** 命令面板的界面文本（简体中文，源语言）。 */
export default {
  title: '命令面板',
  clear: '清空输入',
  loading: '正在加载搜索结果…',
  empty: '没有匹配的项目、页面或命令',
  currentBadge: '当前',
  mcpRunning: '运行中',
  mcpStopped: '已停止',
  placeholders: {
    all: '搜索页面、本地项目、组件或命令…',
    commands: '搜索工作台命令…',
    projects: '搜索本地项目…',
    docs: '搜索官方开发文档标题…'
  },
  modes: {
    all: '全部',
    commands: '命令',
    projects: '项目',
    docs: '文档'
  },
  groups: {
    recent: '最近使用',
    projects: '本地项目',
    components: '平台组件',
    pages: '页面与标签',
    commands: '快捷命令',
    docs: '开发文档'
  },
  keys: {
    esc: 'Esc',
    arrows: '↑↓',
    enter: 'Enter',
    tab: 'Tab'
  },
  hints: {
    move: '切换选项',
    select: '执行或跳转',
    mode: '切换范围'
  },
  commands: {
    switchTheme: '切换主题：{name}',
    themeSubtitle: '界面外观',
    switchLocale: '切换语言：{name}',
    localeSubtitle: '界面语言',
    switchAccount: '切换账号：{name}',
    openLogs: '打开日志与调试窗口',
    openLogsSubtitle: '开发测试',
    rescanDevpacks: '重新扫描本机开发包',
    startMcp: '启动 MCP 服务',
    stopMcp: '停止 MCP 服务',
    checkUpdate: '检查应用更新'
  },
  projectActions: {
    editor: '用 VS Code 打开',
    folder: '打开目录',
    testing: '开发测试',
    review: '模拟审查',
    platform: '平台关联'
  },
  componentActions: {
    edit: '编辑组件',
    analytics: '查看数据'
  },
  feedback: {
    devpacksRescanned: '已重新扫描本机开发包',
    updateChecked: '已完成更新检查'
  }
}
