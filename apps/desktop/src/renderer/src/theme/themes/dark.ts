/** 深色主题：主要取值见 docs/ui/design-system.md §3，也是各主题的键名基准。 */
import { WINDOW_CHROME } from '../../../../shared/window-chrome'

const chrome = WINDOW_CHROME.colors.dark

export const darkColors = {
  primary: '#52a535',
  primaryHover: '#6cc349',
  primaryPressed: '#3c8527',
  primarySoft: 'rgba(82, 165, 53, 0.14)',
  onPrimary: '#0e1b0a',
  onColor: '#ffffff',
  success: '#6cc349',
  successSoft: 'rgba(108, 195, 73, 0.14)',
  info: '#5b9bff',
  infoSoft: 'rgba(91, 155, 255, 0.14)',
  warning: '#e3a93d',
  warningSoft: 'rgba(227, 169, 61, 0.14)',
  error: '#f0716a',
  errorSoft: 'rgba(240, 113, 106, 0.14)',
  purple: '#b892ff',
  purpleSoft: 'rgba(184, 146, 255, 0.14)',
  cyan: '#4cc9d4',
  cyanSoft: 'rgba(76, 201, 212, 0.14)',
  // “最新”等少量强调用金色，不用于状态（状态用 success / warning / error）
  gold: '#f2c14e',
  goldSoft: 'rgba(242, 193, 78, 0.16)',
  // 项目关系：前置依赖 / 合集 / 共享资源（图例、关系标记、高亮描边）
  relDepends: '#5b9bff',
  bgBase: chrome.titleBarColor,
  bgPanel: chrome.backgroundColor,
  bgRaised: '#2b2f36',
  bgStrong: '#3a3f47',
  bgOverlay: '#2a2e35',
  scrim: 'rgba(10, 11, 13, 0.62)',
  shadow: 'rgba(0, 0, 0, 0.28)',
  scrollbar: '#3a3f47',
  border: '#2e3238',
  borderStrong: '#3a3f47',
  // 按钮、输入框等可操作控件的描边：在卡片底色上也要一眼可辨
  borderControl: '#4d545f',
  borderControlHover: '#6a727e',
  text: chrome.symbolColor,
  text2: '#a9afb9',
  text3: '#8a919c',
  textDisabled: '#5f6670',
  // 富文本等内容里的链接
  link: '#7fb2ff',
  // 页内查找：全部匹配为淡金色底，当前匹配为橙色底深色字
  findMatch: 'rgba(242, 193, 78, 0.32)',
  findCurrent: '#f0a03c',
  onFind: '#1b1d21',
  // 日志窗口的语法着色：时间戳、数字、字符串与对象表示
  logStamp: '#a98ae0',
  logNumber: '#b9a6f7',
  logString: '#cf8ce8',
  logRepr: '#e27bd5',
  // 文档代码块的着色（highlight.js 的类名），底色为 bgBase
  codeKeyword: '#c792ea',
  codeString: '#c3e88d',
  codeNumber: '#f78c6c',
  codeComment: '#7f8794',
  codeTitle: '#82aaff',
  codeBuiltIn: '#ffcb6b',
  codeMeta: '#89ddff',
  // 文档中的“服务端”“客户端”标签，沿用官网的红、蓝两色
  docServer: '#ff6b6b',
  docClient: '#8b8bff'
} as const

/** 一套主题的全部颜色：键与深色主题完全一致。 */
export type ThemeColors = { readonly [K in keyof typeof darkColors]: string }
