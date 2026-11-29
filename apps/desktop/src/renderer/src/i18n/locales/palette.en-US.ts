/** 英文界面文本（命令面板）：机器翻译，未经人工复审，不确定准确性。 */
import type paletteZh from './palette.zh-CN'

const palette: typeof paletteZh = {
  title: 'Command Palette',
  clear: 'Clear query',
  loading: 'Loading results…',
  empty: 'No matching projects, pages or commands',
  currentBadge: 'Current',
  mcpRunning: 'Running',
  mcpStopped: 'Stopped',
  placeholders: {
    all: 'Search pages, local projects, components or commands…',
    commands: 'Search workbench commands…',
    projects: 'Search local projects…',
    docs: 'Search official developer docs…'
  },
  modes: {
    all: 'All',
    commands: 'Commands',
    projects: 'Projects',
    docs: 'Docs'
  },
  groups: {
    recent: 'Recent',
    projects: 'Local Projects',
    components: 'Platform Components',
    pages: 'Pages & Tabs',
    commands: 'Quick Commands',
    docs: 'Developer Docs'
  },
  keys: {
    esc: 'Esc',
    arrows: '↑↓',
    enter: 'Enter',
    tab: 'Tab'
  },
  hints: {
    move: 'Navigate',
    select: 'Run or open',
    mode: 'Switch scope'
  },
  commands: {
    switchTheme: 'Switch theme: {name}',
    themeSubtitle: 'Appearance',
    switchLocale: 'Switch language: {name}',
    localeSubtitle: 'Interface language',
    switchAccount: 'Switch account: {name}',
    openLogs: 'Open logs and debug window',
    openLogsSubtitle: 'Dev testing',
    rescanDevpacks: 'Rescan local dev packs',
    startMcp: 'Start MCP server',
    stopMcp: 'Stop MCP server',
    checkUpdate: 'Check for updates'
  },
  projectActions: {
    editor: 'Open in VS Code',
    folder: 'Open folder',
    testing: 'Dev testing',
    review: 'Machine review',
    platform: 'Platform'
  },
  componentActions: {
    edit: 'Edit component',
    analytics: 'View analytics'
  },
  feedback: {
    devpacksRescanned: 'Local dev packs rescanned',
    updateChecked: 'Update check completed'
  }
}

export default palette
