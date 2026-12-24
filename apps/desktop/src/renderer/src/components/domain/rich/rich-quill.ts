/**
 * Quill 的装配：只注册网页端工具栏用到的格式；粘贴时丢弃图片与不允许域名的链接（与网页端一致）。
 * 输出的 HTML 由主进程按同一份白名单校验（main/infra/rich-html.ts）。
 */
import Quill, { type Delta as DeltaType, type Op } from 'quill/core'
import Bold from 'quill/formats/bold'
import Italic from 'quill/formats/italic'
import Underline from 'quill/formats/underline'
import Strike from 'quill/formats/strike'
import Link from 'quill/formats/link'
import Image from 'quill/formats/image'
import { SizeClass } from 'quill/formats/size'
import { AlignClass } from 'quill/formats/align'
import { ColorStyle } from 'quill/formats/color'
import { BackgroundStyle } from 'quill/formats/background'
import 'quill/dist/quill.core.css'
import './rich-content.css'
import { richLinkAllowed } from '../../../../../shared/rich-link'

export type RichToolset = 'full' | 'guide'

/** 网页端：详情编辑器为完整工具栏；攻略编辑器只有加粗、颜色与图片。 */
export const RICH_FORMATS: Readonly<Record<RichToolset, readonly string[]>> = {
  full: [
    'size',
    'bold',
    'italic',
    'underline',
    'strike',
    'align',
    'color',
    'background',
    'link',
    'image'
  ],
  guide: ['bold', 'color', 'image']
}

let registered = false

function register(): void {
  if (registered) return
  registered = true
  Quill.register(
    {
      'formats/bold': Bold,
      'formats/italic': Italic,
      'formats/underline': Underline,
      'formats/strike': Strike,
      'formats/link': Link,
      'formats/image': Image,
      'formats/size': SizeClass,
      'formats/align': AlignClass,
      'formats/color': ColorStyle,
      'formats/background': BackgroundStyle
    },
    true
  )
}

export type PasteNotice = 'image' | 'link'

export interface RichRange {
  readonly index: number
  readonly length: number
}

interface Options {
  readonly toolset: RichToolset
  readonly placeholder?: string
  readonly readOnly?: boolean
  readonly onPasteDropped?: (notice: PasteNotice) => void
  /** 拖入或粘贴图片文件时的处理；未提供时回退为提示用户经工具栏上传，绝不插入 base64。 */
  readonly onImageFiles?: (range: RichRange, files: readonly File[]) => void
}

export interface RichQuill {
  readonly quill: Quill
  /** 载入已有内容：不触发 text-change 的用户事件，也不经过粘贴限制。 */
  load(html: string): void
  /** 当前内容；空文档为空串。空行写成 <p><br></p>，与网页端一致。 */
  html(): string
}

// 传入非空且长度不少于默认值的类型列表并覆盖 handler，避免 Quill 内部 lodash.merge 保留默认的 base64 插入逻辑
const UPLOADER_IMAGE_MIMES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/bmp']

function guardPaste(quill: Quill, isLoading: () => boolean, notify: Options['onPasteDropped']) {
  const DeltaClass = Quill.import('delta') as typeof DeltaType
  quill.clipboard.addMatcher('IMG', (_node, delta) => {
    if (isLoading()) return delta
    notify?.('image')
    return new DeltaClass()
  })
  quill.clipboard.addMatcher('A', (_node, delta) => {
    if (isLoading()) return delta
    let dropped = false
    const ops = delta.ops.map((op: Op) => {
      const href = op.attributes?.['link']
      if (typeof href !== 'string' || richLinkAllowed(href)) return op
      dropped = true
      const attributes = { ...op.attributes }
      delete attributes['link']
      return { ...op, attributes }
    })
    if (dropped) notify?.('link')
    return new DeltaClass(ops)
  })
}

export function createRichQuill(el: HTMLElement, options: Options): RichQuill {
  register()
  const quill = new Quill(el, {
    formats: [...RICH_FORMATS[options.toolset]],
    placeholder: options.placeholder ?? '',
    readOnly: options.readOnly ?? false,
    modules: {
      toolbar: false,
      uploader: {
        mimetypes: UPLOADER_IMAGE_MIMES,
        handler(range: RichRange, files: File[]) {
          if (options.readOnly || !quill.isEnabled()) return
          if (options.onImageFiles) options.onImageFiles(range, files)
          else options.onPasteDropped?.('image')
        }
      }
    }
  })
  let loading = false
  guardPaste(quill, () => loading, options.onPasteDropped)
  return {
    quill,
    load(html) {
      loading = true
      try {
        quill.setContents(quill.clipboard.convert({ html }), 'silent')
      } finally {
        loading = false
      }
    },
    html() {
      if (quill.getLength() <= 1) return ''
      return quill
        .getSemanticHTML()
        .replace(/<p><\/p>/g, '<p><br></p>')
        .replace(/&nbsp;/g, ' ')
    }
  }
}
