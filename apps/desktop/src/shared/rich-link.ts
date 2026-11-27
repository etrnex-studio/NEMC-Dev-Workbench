/** 富文本链接只允许平台认可的域名（网页端粘贴时的限制）；主进程校验与界面编辑共用。 */
const RICH_LINK_HOSTS = ['163.com', 'youdao.com', 'netease.com'] as const

export function richLinkAllowed(href: string): boolean {
  try {
    const url = new URL(href)
    const host = url.hostname.toLowerCase()
    return (
      (url.protocol === 'https:' || url.protocol === 'http:') &&
      RICH_LINK_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))
    )
  } catch {
    return false
  }
}
