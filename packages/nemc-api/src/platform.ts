/** 开发者平台的地址与会话常量；证据等级见 docs/internal/platform/README.md §1、§2。 */

/** 业务 API 基址；只由主进程使用，不接受渲染进程传入。 */
export const PLATFORM_API_BASE = 'https://mc-launcher.webapp.163.com/'

/** 网页端登录页，官方登录窗口加载它。 */
export const PLATFORM_LOGIN_URL = 'https://mcdev.webapp.163.com/#/login'

/** 写入会话 Cookie 时使用的地址与域。 */
export const SESSION_COOKIE_URL = 'https://mc-launcher.webapp.163.com/'
export const SESSION_COOKIE_DOMAIN = '.163.com'

/** /users/me 重签 NTES_SESS 时的 Max-Age；粘贴的请求头不带有效期时沿用它。 */
export const SESSION_LIFETIME_SECONDS = 432_000

/** 登录过程中允许顶层导航到的域名后缀（仅 https）。 */
export const LOGIN_NAVIGATION_SUFFIXES = ['.163.com', '.netease.com', '.127.net'] as const

/** 网页端登录成功后进入的路由。 */
export const SIGNED_IN_ROUTES = ['#/checkin', '#/square'] as const

/** filepicker 文件服务（不在业务 API 基址下）。 */
export const UPLOAD_ENDPOINTS = {
  plain: 'https://fp.ps.netease.com/x19/file/new/',
  secure: 'https://pfp.ps.netease.com/x19s/file/new/'
} as const

/** 网页端的来源；网页端从这里发出文件上传请求。 */
export const WEBAPP_ORIGIN = 'https://mcdev.webapp.163.com'

/**
 * 需要带网页端来源头（Origin、Referer）的地址：文件服务只接受网页端来源的上传（ADR-0013）。
 * 业务 API 不在其中。
 */
export const WEBAPP_ORIGIN_URLS = [
  'https://fp.ps.netease.com/*',
  'https://pfp.ps.netease.com/*'
] as const
