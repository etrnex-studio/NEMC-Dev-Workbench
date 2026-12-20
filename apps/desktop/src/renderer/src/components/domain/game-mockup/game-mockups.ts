/**
 * 游戏画面示意图：底图为工作台自绘的 16:9 示意（不是游戏截图），区域为相对整幅画面的百分比，
 * 取自网页端示意图的定位。替换底图时保持 16:9 与区域位置（docs/internal/platform/features/components.md §4.11）。
 */
import itemDetail from '../../../assets/previews/item-detail.svg'
import modCenter from '../../../assets/previews/mod-center.svg'
import resourceCenter from '../../../assets/previews/pe-resource.svg'

export interface MockupRect {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

export type MockupScene = 'modCenter' | 'itemDetail' | 'resourceCenter'
export type MockupArea = 'icon' | 'carousel' | 'detail' | 'banner'

export const GAME_MOCKUPS: Readonly<
  Record<MockupScene, { background: string; areas: Partial<Record<MockupArea, MockupRect>> }>
> = {
  modCenter: {
    background: modCenter,
    areas: { icon: { left: 19.95, top: 16.48, width: 14.48, height: 25.74 } }
  },
  itemDetail: {
    background: itemDetail,
    areas: {
      carousel: { left: 14.48, top: 25.74, width: 41.67, height: 41.2 },
      detail: { left: 61.25, top: 42.59, width: 33.23, height: 39.63 }
    }
  },
  // 手机版资源中心推荐页：“猜你喜欢”的大轮播图（编辑页的首页轮播推广图 940×450 与推广位共用）
  resourceCenter: {
    background: resourceCenter,
    areas: { banner: { left: 19.79, top: 46.3, width: 47.14, height: 39.81 } }
  }
}

/** 图片槽位 → 示意图位置（网页端：5 为资源图标，1001～1003 为轮播图，banner 为资源中心首页轮播推广图）。 */
export const SLOT_MOCKUPS: Readonly<
  Record<number | 'banner', { scene: MockupScene; area: MockupArea }>
> = {
  banner: { scene: 'resourceCenter', area: 'banner' },
  5: { scene: 'modCenter', area: 'icon' },
  1001: { scene: 'itemDetail', area: 'carousel' },
  1002: { scene: 'itemDetail', area: 'carousel' },
  1003: { scene: 'itemDetail', area: 'carousel' }
}
