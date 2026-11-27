/** 允许界面直接显示的平台图片：https 且域名属于平台 CDN；演示数据使用 data:image。 */
const IMAGE_HOSTS = ['.163.com', '.127.net', '.126.net', '.netease.com']

export function safeImageUrl(url: string): string {
  if (url.startsWith('data:image/')) return url
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.toLowerCase()
    return parsed.protocol === 'https:' && IMAGE_HOSTS.some((h) => host.endsWith(h)) ? url : ''
  } catch {
    return ''
  }
}
