import type { PromotionImageSpec, PromotionSlot, PromotionSlotKey } from './promotion.types'

const MB = 1024 * 1024
const image = (width: number, height: number, maxMb = 10): PromotionImageSpec => ({
  width,
  height,
  maxBytes: maxMb * MB
})

/** 推广位置与平台 position_id、素材规格的对应（证据 B，见 docs/internal/platform/features/promotion.md）。 */
export const PROMOTION_SLOTS: Readonly<Record<PromotionSlotKey, PromotionSlot>> = {
  wonderfulWorld: {
    key: 'wonderfulWorld',
    platform: 'pc',
    applyPositionId: '3',
    auctionPositionId: '4',
    image: image(1082, 300),
    categories: ['comp', 'multi']
  },
  fansPlatform: {
    key: 'fansPlatform',
    platform: 'pc',
    applyPositionId: '14',
    image: image(480, 270, 2),
    weekendOnly: true,
    categories: ['comp', 'multi']
  },
  gameCenter: {
    key: 'gameCenter',
    platform: 'pc',
    applyPositionId: '1',
    auctionPositionId: '2',
    image: image(1082, 300),
    categories: ['multi']
  },
  popupWindow: {
    key: 'popupWindow',
    platform: 'pc',
    applyPositionId: '8',
    auctionPositionId: '9',
    image: image(700, 540),
    categories: ['multi']
  },
  componentCenter: {
    key: 'componentCenter',
    platform: 'pc',
    applyPositionId: '11',
    image: image(1082, 300),
    specialPromotion: true,
    categories: ['comp']
  },
  hotItem: {
    key: 'hotItem',
    platform: 'pc',
    applyPositionId: '13',
    image: null,
    categories: ['multi']
  },
  resourceCenter: {
    key: 'resourceCenter',
    platform: 'pe',
    applyPositionId: '6',
    auctionPositionId: '7',
    image: image(940, 450),
    categories: ['pe', 'pe_multi']
  },
  peGame: {
    key: 'peGame',
    platform: 'pe',
    applyPositionId: '10',
    image: image(940, 280),
    specialPromotion: true,
    revisionOnly: true,
    categories: ['pe_multi']
  }
}

/** 我的申请中 position_name 字段的取值。 */
export const POSITION_KEYS: Readonly<
  Record<string, PromotionSlotKey | 'hotItemNewGame' | 'hotItemActivity'>
> = {
  wonderfulworld: 'wonderfulWorld',
  gamecenter: 'gameCenter',
  resourcecenter: 'resourceCenter',
  popupwindow: 'popupWindow',
  pegamebanner: 'peGame',
  componentcenter: 'componentCenter',
  hotitem_new_game: 'hotItemNewGame',
  hotitem_activity: 'hotItemActivity',
  fansplateform: 'fansPlatform'
}
