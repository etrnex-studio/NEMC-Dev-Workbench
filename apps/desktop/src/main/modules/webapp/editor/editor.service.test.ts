import { describe, expect, it } from 'vitest'
import { fail, ok } from '@workbench/shared'
import type { EditorConsts, EditorUser, NemcClient } from '@workbench/nemc-api'
import type { EditorFormInput } from '../../../../shared/dto/editor'
import { checkRichHtml, richImages } from '../../../infra/rich-html'
import { cleanRichHtml } from '../../../infra/rich-html-clean'
import { imageAllowance, saveItem, toSaveInput } from './editor.save'
import type { StoredUpload, UploadLookup } from './editor.uploads'
import { probeMp4, videoProblem } from './editor.video'

describe('富文本校验', () => {
  const original = '<p>第一段</p><p><img src="https://x.163.com/a.png?x=1&amp;y=2"></p>'
  const uploads = {
    ownsUrl: (url: string) => url === 'https://x.163.com/new.png'
  } as unknown as UploadLookup
  const allow = imageAllowance(uploads, richImages(original))
  const check = (html: string) => checkRichHtml(html, allow)

  it('接受 Quill 的格式：字号、对齐、颜色、粗斜体、允许域名的链接、原图与本次上传的图', () => {
    const html =
      '<p class="ql-align-center"><span class="ql-size-large" style="color: red; background-color: rgb(0, 0, 0);">标题</span></p>' +
      '<p><strong>粗</strong><em>斜</em><u>下</u><s>删</s><br></p>' +
      '<p><a href="https://mc.163.com/x" rel="noopener noreferrer" target="_blank">链接</a></p>' +
      '<p><img src="https://x.163.com/a.png?x=1&amp;y=2"><img src="https://x.163.com/new.png"></p>'
    expect(check(html)).toEqual({ kind: 'ok', value: html })
  })

  it('拒绝脚本、事件属性、外部样式、其他域名的链接与来历不明的图', () => {
    expect(check('<p><script>x</script></p>')).toMatchObject({ code: 'rich_unsupported' })
    expect(check('<p><img src="https://x.163.com/new.png" onerror="x"></p>')).toMatchObject({
      code: 'rich_unsupported'
    })
    expect(check('<p style="position: fixed">x</p>')).toMatchObject({ code: 'rich_unsupported' })
    expect(check('<p><a href="https://evil.invalid/">x</a></p>')).toMatchObject({
      code: 'rich_unsupported'
    })
    expect(check("<p><img src='https://x.163.com/new.png'></p>")).toMatchObject({
      code: 'rich_malformed'
    })
    expect(check('<p>a > b</p>')).toMatchObject({ code: 'rich_malformed' })
    expect(check('<p><img src="https://x.163.com/other.png"></p>')).toMatchObject({
      code: 'upload_expired'
    })
  })
})

describe('平台富文本清洗', () => {
  it('去掉脚本与事件属性，不认识的块级标签按段落处理，只留合规的格式', () => {
    const html =
      '<div class="ql-align-center x" onclick="a()">标题<script>alert(1)</script></div>' +
      '<p><span style="color:red;position:fixed">红</span><a href="javascript:x">坏</a>' +
      '<a href=\'https://mc.163.com/a?b=1&c=2\'>好</a><img src="https://x.163.com/a.png" onerror="x"></p>' +
      '<!-- 注释 --><h2>小标题</h2>a > b'
    expect(cleanRichHtml(html)).toBe(
      '<p class="ql-align-center">标题</p>' +
        '<p><span style="color: red;">红</span><a>坏</a>' +
        '<a href="https://mc.163.com/a?b=1&amp;c=2">好</a><img src="https://x.163.com/a.png"></p>' +
        '<p>小标题</p>a &gt; b'
    )
  })
})

function box(type: string, ...parts: Uint8Array[]): Uint8Array {
  const size = 8 + parts.reduce((n, p) => n + p.length, 0)
  const out = new Uint8Array(size)
  new DataView(out.buffer).setUint32(0, size)
  out.set(new TextEncoder().encode(type), 4)
  let at = 8
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

function bytes(length: number, write: (view: DataView, raw: Uint8Array) => void): Uint8Array {
  const raw = new Uint8Array(length)
  write(new DataView(raw.buffer), raw)
  return raw
}

function mp4(width: number, height: number, seconds: number, codec = 'avc1'): Uint8Array {
  const mvhd = bytes(20, (v) => {
    v.setUint32(12, 1000)
    v.setUint32(16, seconds * 1000)
  })
  const hdlr = bytes(12, (_v, raw) => raw.set(new TextEncoder().encode('vide'), 8))
  const stsd = bytes(8 + 36, (v, raw) => {
    raw.set(new TextEncoder().encode(codec), 12)
    v.setUint16(8 + 32, width)
    v.setUint16(8 + 34, height)
  })
  const trak = box(
    'trak',
    box('mdia', box('hdlr', hdlr), box('minf', box('stbl', box('stsd', stsd))))
  )
  return Uint8Array.from([
    ...box('ftyp', new TextEncoder().encode('isom'), new Uint8Array(4)),
    ...box('moov', box('mvhd', mvhd), trak)
  ])
}

describe('视频检查', () => {
  it('读取品牌、时长、编码与尺寸', () => {
    expect(probeMp4(mp4(1920, 1080, 60))).toMatchObject({
      brands: ['isom'],
      seconds: 60,
      codec: 'avc1',
      width: 1920,
      height: 1080
    })
  })

  it('按网页端规则：编码、16:9、90 秒', () => {
    expect(videoProblem(probeMp4(mp4(1920, 1080, 90)))).toBeNull()
    expect(videoProblem(probeMp4(mp4(1920, 1080, 91)))).toBe('duration')
    expect(videoProblem(probeMp4(mp4(1080, 1080, 30)))).toBe('ratio')
    expect(videoProblem(probeMp4(mp4(1920, 1080, 30, 'hvc1')))).toBe('codec')
    expect(videoProblem(probeMp4(new Uint8Array(16)))).toBe('read')
  })
})

const stored: StoredUpload = {
  voucher: { body: '{"url": "u"}', fileType: 'image', sign: 's' },
  size: 3,
  name: 'pack.zip',
  url: 'https://x.163.com/u.png'
}

const uploads = {
  get: (id: string) => (id === '00000000-0000-4000-8000-000000000001' ? stored : undefined)
} as unknown as UploadLookup

const form = (patch: Partial<EditorFormInput>): EditorFormInput =>
  ({
    variant: 'legacy',
    original: true,
    proof: null,
    info: null,
    guides: [],
    resources: [],
    channels: {},
    banner: null,
    video: null,
    ...patch
  }) as EditorFormInput

const user = { official: false, canSetDlc: false, canSetAiCommands: true } as EditorUser
const consts = { chargeTypes: ['gift packs', 'worlds'] } as unknown as EditorConsts
const upload = { kind: 'upload', uploadId: '00000000-0000-4000-8000-000000000001' } as const

describe('表单 → 保存输入', () => {
  it('上传 ID 换成凭证，资源包带文件名；旧版非官方去掉 gift packs', () => {
    const input = toSaveInput(
      form({
        resources: [{ ...upload, addVersion: true }],
        channels: { '5': upload, '7': { kind: 'keep' }, '8': null }
      }),
      { uploads, user, consts, infoImages: [] }
    )
    expect(input).toMatchObject({
      kind: 'ok',
      value: {
        chargeType: 'worlds',
        permissions: { dlc: false, aiCommands: true },
        resources: [{ kind: 'upload', name: 'pack.zip', addVersion: true }],
        channels: { '5': { kind: 'upload', size: 3 }, '7': { kind: 'keep' }, '8': null }
      }
    })
  })

  it('凭证失效时整体失败', () => {
    const lost = { kind: 'upload', uploadId: '00000000-0000-4000-8000-000000000009' } as const
    const input = toSaveInput(form({ banner: lost }), { uploads, user, consts, infoImages: [] })
    expect(input).toMatchObject({ kind: 'invalid', code: 'upload_expired' })
  })
})

describe('新建保存', () => {
  const fakeClient = (createdAt: number | null) =>
    ({
      editor: {
        user: async () => ok(user),
        consts: async () => ok(consts),
        save: async () => fail('rejected', '服务器异常', { code: 'error' })
      },
      listing: {
        list: async () => ok({ total: 1, items: [{ id: '77', name: '演示', createdAt }] })
      }
    }) as unknown as NemcClient
  const request = { itemId: null, form: form({ name: '演示' }), checkApply: true }

  it('平台报错但刚建好同名组件时按成功处理', async () => {
    const result = await saveItem(fakeClient(Date.now() - 1000), uploads, request)
    expect(result).toEqual(ok({ itemId: '77', needCheckApply: false, queueLength: 0 }))
  })

  it('同名组件是很早以前创建的就保留原错误', async () => {
    const result = await saveItem(fakeClient(Date.now() - 86_400_000), uploads, request)
    expect(result).toMatchObject({ kind: 'rejected', message: '服务器异常' })
  })
})
