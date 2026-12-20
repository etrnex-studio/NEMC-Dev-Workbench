import type { ListingDetail, NemcClient } from '@workbench/nemc-api'
import { isOk, ok, type Result } from '@workbench/shared'
import { describe, expect, it, vi } from 'vitest'
import type { WebappDeps } from './webapp.context'
import {
  createPlatformImageDownloader,
  resolvePlatformImageUrl,
  type PlatformMediaSource
} from './webapp.cover-download'

function makeDownloader(options: { demo?: boolean; media?: Partial<PlatformMediaSource> }) {
  const detailCalls = vi.fn(async () =>
    ok({
      images: options.media?.images ?? [],
      bannerUrl: options.media?.bannerUrl ?? '',
      videos: options.media?.videos ?? []
    } as unknown as ListingDetail)
  )
  const fetchImage = vi.fn(async (url: string): Promise<Result<Uint8Array>> => {
    return ok(new TextEncoder().encode(url))
  })
  const gate = {
    demo: async () => options.demo ?? false,
    read: async <T>(fn: (client: NemcClient) => Promise<Result<T>>) =>
      fn({ listing: { detail: detailCalls } } as unknown as NemcClient)
  } as unknown as WebappDeps['gate']
  return {
    downloader: createPlatformImageDownloader({ gate, fetchImage }),
    detailCalls,
    fetchImage
  }
}

describe('平台图片解析与批量下载', () => {
  it('按槽位优先级解析图标、轮播图、首页轮播推广图与视频封面', () => {
    const media: PlatformMediaSource = {
      images: [
        { slotId: 1003, url: 'https://g79.gdl.netease.com/c3.png' },
        { slotId: 5, url: 'https://g79.gdl.netease.com/icon.png' },
        { slotId: 1002, url: 'https://g79.gdl.netease.com/c2.png' },
        { slotId: 7, url: 'https://g79.gdl.netease.com/vip.png' }
      ],
      bannerUrl: 'https://g79.gdl.netease.com/banner.png',
      videos: [{ coverUrl: 'https://g79.gdl.netease.com/vcover.png' }]
    }
    expect(resolvePlatformImageUrl(media, 'icon')).toEqual(
      ok('https://g79.gdl.netease.com/icon.png')
    )
    expect(resolvePlatformImageUrl(media, 'first-carousel')).toEqual(
      ok('https://g79.gdl.netease.com/c2.png')
    )
    expect(
      resolvePlatformImageUrl(
        {
          images: [
            { slotId: 1001, url: 'http://unsafe.example.com/bad.png' },
            { slotId: 1002, url: 'https://g79.gdl.netease.com/good.png' }
          ],
          bannerUrl: '',
          videos: []
        },
        'first-carousel'
      )
    ).toEqual(ok('https://g79.gdl.netease.com/good.png'))
    expect(resolvePlatformImageUrl(media, { kind: 'slot', slotId: 1003 })).toEqual(
      ok('https://g79.gdl.netease.com/c3.png')
    )
    expect(resolvePlatformImageUrl(media, { kind: 'banner' })).toEqual(
      ok('https://g79.gdl.netease.com/banner.png')
    )
    expect(resolvePlatformImageUrl(media, { kind: 'video-cover', index: 0 })).toEqual(
      ok('https://g79.gdl.netease.com/vcover.png')
    )
    expect(resolvePlatformImageUrl(media, { kind: 'slot', slotId: 1001 })).toMatchObject({
      code: 'no_carousel'
    })
    const empty: PlatformMediaSource = { images: [], bannerUrl: '', videos: [] }
    expect(resolvePlatformImageUrl(empty, 'icon')).toMatchObject({ code: 'no_icon' })
    expect(resolvePlatformImageUrl(empty, { kind: 'banner' })).toMatchObject({ code: 'no_banner' })
    expect(resolvePlatformImageUrl(empty, { kind: 'video-cover', index: 0 })).toMatchObject({
      code: 'no_video_cover'
    })
  })

  it('componentImages 仅请求一次详情，并发下载图标与首张轮播图且缺图互不影响', async () => {
    const { downloader, detailCalls } = makeDownloader({
      media: {
        images: [
          { slotId: 1002, url: 'https://g79.gdl.netease.com/shot2.png' },
          { slotId: 1001, url: 'https://g79.gdl.netease.com/shot1.png' }
        ]
      }
    })
    const result = await downloader.componentImages('100', {
      cover: 'icon',
      background: 'first-carousel'
    })
    expect(detailCalls).toHaveBeenCalledTimes(1)
    expect(isOk(result)).toBe(true)
    if (!isOk(result)) return
    expect(result.value.cover).toMatchObject({ kind: 'invalid', code: 'no_icon' })
    expect(isOk(result.value.background)).toBe(true)
    if (isOk(result.value.background)) {
      expect(new TextDecoder().decode(result.value.background.value)).toBe(
        'https://g79.gdl.netease.com/shot1.png'
      )
    }
  })

  it('演示账号直接拒绝下载平台图片', async () => {
    const { downloader, detailCalls } = makeDownloader({ demo: true })
    expect(await downloader.componentImage('100', 'first-carousel')).toMatchObject({
      code: 'demo_cover'
    })
    expect(detailCalls).not.toHaveBeenCalled()
  })
})
