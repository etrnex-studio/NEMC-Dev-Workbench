/** 平台组件的图标、轮播图、首页轮播推广图与视频封面下载器：供项目外观与平台拉取复用。 */
import { fail, isOk, ok, type Result } from '@workbench/shared'
import {
  isPlatformCarouselSlot,
  PLATFORM_ICON_SLOT,
  type PlatformImageRef,
  type PlatformImageTarget
} from '../../../shared/dto/listing'
import { safeImageUrl } from '../../infra/image-url'
import type { WebappDeps } from './webapp.context'

export interface PlatformMediaSource {
  readonly images: readonly { readonly slotId: number; readonly url: string }[]
  readonly bannerUrl: string
  readonly videos: readonly { readonly coverUrl: string }[]
}

function findSlotUrl(media: PlatformMediaSource, slotId: number): string {
  return media.images.find((image) => image.slotId === slotId)?.url ?? ''
}

function resolveRefUrl(media: PlatformMediaSource, ref: PlatformImageRef): Result<string> {
  if (ref.kind === 'banner') {
    return media.bannerUrl
      ? ok(media.bannerUrl)
      : fail('invalid', '这个组件还没有首页轮播推广图', { code: 'no_banner' })
  }
  if (ref.kind === 'video-cover') {
    const url = media.videos[ref.index]?.coverUrl ?? ''
    return url ? ok(url) : fail('invalid', '这个组件还没有视频封面', { code: 'no_video_cover' })
  }
  const url = findSlotUrl(media, ref.slotId)
  if (url) return ok(url)
  return ref.slotId === PLATFORM_ICON_SLOT
    ? fail('invalid', '这个组件还没有图标', { code: 'no_icon' })
    : fail('invalid', '这个组件还没有对应的轮播图', { code: 'no_carousel' })
}

/** 从组件详情媒体中解析目标图片的下载地址。 */
export function resolvePlatformImageUrl(
  media: PlatformMediaSource,
  target: PlatformImageTarget
): Result<string> {
  if (target === 'icon') return resolveRefUrl(media, { kind: 'slot', slotId: PLATFORM_ICON_SLOT })
  if (target === 'first-carousel') {
    const first = media.images
      .filter((image) => isPlatformCarouselSlot(image.slotId) && safeImageUrl(image.url) !== '')
      .sort((a, b) => a.slotId - b.slotId)[0]
    return first ? ok(first.url) : fail('invalid', '这个组件还没有轮播图', { code: 'no_carousel' })
  }
  return resolveRefUrl(media, target)
}

export function createPlatformImageDownloader(deps: Pick<WebappDeps, 'gate' | 'fetchImage'>) {
  async function loadDetailMedia(componentId: string): Promise<Result<PlatformMediaSource>> {
    // 演示数据的图片是界面生成的矢量图，不是平台上的图片文件
    if ((await deps.gate.demo()) === true) {
      return fail('invalid', '演示账号的组件图片不能下载', { code: 'demo_cover' })
    }
    const detail = await deps.gate.read((client) => client.listing.detail(componentId))
    return isOk(detail) ? ok(detail.value) : detail
  }

  async function downloadTarget(
    media: PlatformMediaSource,
    target: PlatformImageTarget
  ): Promise<Result<Uint8Array>> {
    const resolved = resolvePlatformImageUrl(media, target)
    if (!isOk(resolved)) return resolved
    return deps.fetchImage(resolved.value)
  }

  async function componentImage(
    componentId: string,
    target: PlatformImageTarget = 'icon'
  ): Promise<Result<Uint8Array>> {
    const media = await loadDetailMedia(componentId)
    if (!isOk(media)) return media
    return downloadTarget(media.value, target)
  }

  /** 一次读取组件详情后并发下载多张图片，各自独立返回结果，缺图互不影响。 */
  async function componentImages<K extends string>(
    componentId: string,
    targets: Readonly<Record<K, PlatformImageTarget>>
  ): Promise<Result<Record<K, Result<Uint8Array>>>> {
    const media = await loadDetailMedia(componentId)
    if (!isOk(media)) return media
    const entries = await Promise.all(
      (Object.entries(targets) as [K, PlatformImageTarget][]).map(
        async ([key, target]) => [key, await downloadTarget(media.value, target)] as const
      )
    )
    return ok(Object.fromEntries(entries) as Record<K, Result<Uint8Array>>)
  }

  return { componentImage, componentImages }
}
