import { isOk } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { toComboInput } from './combo.service'

describe('整合包：提交前的转换', () => {
  const form = {
    name: 'n',
    defaultDiscount: 90,
    timeLimitDiscounts: [],
    items: [],
    infoHtml: '<p>第一行</p><p class="ql-align-center"><strong>第二行</strong></p>',
    updateSummary: '',
    images: [
      { channelId: 1, url: 'https://a.163.com/old.png', required: true, version: '1' },
      { channelId: 2, url: 'https://a.163.com/new.png', required: false, version: '1' }
    ],
    video: { url: 'https://a.163.com/v.mp4', size: 1, coverUrl: 'https://a.163.com/c.png' },
    weakOffline: false,
    weakOfflineReason: ''
  }
  const voucher = { body: '{"url": "n"}', fileType: 'image', sign: 's' }
  const voucherFor = (url: string) => (url.includes('new') || url.endsWith('.mp4') ? voucher : null)

  it('详情富文本原样提交，本次上传的文件换上凭证', () => {
    const input = toComboInput(form, voucherFor)
    expect(isOk(input)).toBe(true)
    if (!isOk(input)) return
    expect(input.value.infoHtml).toBe(form.infoHtml)
    expect(input.value.images.map((i) => i.voucher)).toEqual([null, voucher])
    expect(input.value.video).toMatchObject({ videoVoucher: voucher, coverVoucher: null })
  })

  it('富文本里只允许平台图床的图片，不接受脚本', () => {
    const img = (src: string) => ({ ...form, infoHtml: `<p><img src="${src}"></p>` })
    expect(toComboInput(img('https://a.163.com/x.png'), voucherFor).kind).toBe('ok')
    expect(toComboInput(img('https://x.com/a.png'), voucherFor)).toMatchObject({
      code: 'upload_expired'
    })
    const script = toComboInput({ ...form, infoHtml: '<script>x</script>' }, voucherFor)
    expect(script).toMatchObject({ code: 'rich_unsupported' })
  })
})
