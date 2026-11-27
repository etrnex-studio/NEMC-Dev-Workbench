import { fail, ok, type Result } from '@workbench/shared'
import { richLinkAllowed } from '../../shared/rich-link'
import { safeImageUrl } from './image-url'

const IMG = /<img\b[^>]*?\bsrc\s*=\s*(["'])(.*?)\1[^>]*>/gi
// 只接受 Quill 输出的规整写法：小写标签、双引号属性
const TAG = /<(\/?)([a-z0-9]+)((?:\s+[a-z-]+="[^"<>]*")*)\s*\/?>/y
const ATTR = /\s+([a-z-]+)="([^"]*)"/g
const MAX_LENGTH = 8_000_000

const decode = (text: string): string =>
  text
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')

/** 平台富文本中的图片地址，按出现顺序。 */
export function richImages(html: string): string[] {
  return [...html.matchAll(IMG)].map((m) => decode(m[2] ?? ''))
}

/** 每种标签允许的属性；格式与网页端编辑器的工具栏一致（字号、粗斜体、下划线、删除线、对齐、颜色、链接、图片）。 */
export const TAGS: Readonly<Record<string, readonly string[]>> = {
  p: ['class'],
  br: [],
  span: ['class', 'style'],
  strong: ['class', 'style'],
  em: ['class', 'style'],
  u: ['class', 'style'],
  s: ['class', 'style'],
  a: ['href', 'rel', 'target', 'class', 'style'],
  // 已有内容里的图片可能带尺寸与说明，Quill 会保留
  img: ['src', 'alt', 'width', 'height']
}
const CLASS = /^ql-(size-(small|large|huge)|align-(center|right|justify))$/
const STYLE =
  /^(color|background-color):\s*(#[0-9a-f]{3,6}|rgb\(\s*\d{1,3},\s*\d{1,3},\s*\d{1,3}\s*\)|[a-z]{3,20})$/i
export type Check = (tag: string, name: string, value: string) => string | null

const when = (passed: boolean, problem: string): string | null => (passed ? null : problem)
const size = (value: string) => when(/^\d{1,4}$/.test(value), '不支持的图片尺寸')

/** 每个属性值的检查；src 不合规时返回 'image'，由调用方换成“上传已失效”。 */
const ATTR_CHECKS: Readonly<
  Record<string, (value: string, allowImage: (src: string) => boolean) => string | null>
> = {
  class: (v) =>
    when(
      v.split(/\s+/).every((c) => CLASS.test(c)),
      '不支持的格式'
    ),
  style: (v) =>
    when(
      v
        .split(';')
        .map((r) => r.trim())
        .filter(Boolean)
        .every((r) => STYLE.test(r)),
      '不支持的样式'
    ),
  href: (v) => when(richLinkAllowed(decode(v)), '链接域名不在允许范围内'),
  rel: (v) => when(v === 'noopener noreferrer', '不支持的链接属性'),
  target: (v) => when(v === '_blank', '不支持的链接属性'),
  alt: () => null,
  width: size,
  height: size,
  src: (v, allowImage) => when(allowImage(decode(v)), 'image')
}

/** 返回不合规的原因；合规时为 null。 */
export const checkAttr =
  (allowImage: (src: string) => boolean): Check =>
  (tag, name, value) => {
    const checkValue = ATTR_CHECKS[name]
    if (!(TAGS[tag] ?? []).includes(name) || !checkValue) return `${tag}.${name}`
    return checkValue(value, allowImage)
  }

function checkTag(match: RegExpExecArray, check: Check): string | null {
  const [, closing, tag = '', attrs = ''] = match
  if (!(tag in TAGS)) return `<${tag}>`
  if (closing) return attrs ? '结束标签不能带属性' : null
  for (const [, name = '', value = ''] of attrs.matchAll(ATTR)) {
    const problem = check(tag, name, value)
    if (problem) return problem
  }
  return null
}

/**
 * 校验编辑器提交的富文本：只允许 Quill 输出的标签、格式类与颜色样式；
 * 图片必须是原有的或本次运行中上传的，链接必须是允许的域名。合规时原样返回。
 */
export function checkRichHtml(html: string, allowImage: (src: string) => boolean): Result<string> {
  if (html.length > MAX_LENGTH) return fail('invalid', '富文本内容过长', { code: 'rich_too_long' })
  const check = checkAttr(allowImage)
  let i = 0
  while (i < html.length) {
    const next = html.indexOf('<', i)
    const text = html.slice(i, next === -1 ? html.length : next)
    if (text.includes('>')) return fail('invalid', '富文本格式不正确', { code: 'rich_malformed' })
    if (next === -1) break
    TAG.lastIndex = next
    const match = TAG.exec(html)
    if (!match) return fail('invalid', '富文本格式不正确', { code: 'rich_malformed' })
    const problem = checkTag(match, check)
    if (problem === 'image') {
      return fail('invalid', '插图的上传结果已失效，请重新上传', { code: 'upload_expired' })
    }
    if (problem) {
      return fail('invalid', `富文本含有不支持的内容：${problem}`, {
        code: 'rich_unsupported',
        params: { item: problem }
      })
    }
    i = TAG.lastIndex
  }
  return ok(html)
}

/** 平台图床上的 https 图片（原有的或刚上传的）；不接受 data: 与外站地址。 */
const platformImage = (src: string): boolean =>
  !src.startsWith('data:') && safeImageUrl(src) === src

/** 编辑页以外的表单（整合包、个性化皮肤、推广申请、活动报名）提交的富文本。 */
export const checkFormRichHtml = (html: string): Result<string> =>
  checkRichHtml(html, platformImage)
