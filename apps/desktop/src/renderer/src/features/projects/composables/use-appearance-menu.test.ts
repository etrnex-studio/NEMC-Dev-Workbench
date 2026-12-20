import { describe, expect, it, vi } from 'vitest'
import type { ItemBrief } from '../../../../../shared/dto/listing'

vi.mock('../../../components/domain/ItemThumb.vue', () => ({ default: {} }))

import { appearanceChangeOf, buildBackgroundOptions } from './use-appearance-menu'

const t = (key: string, params?: Record<string, unknown>) =>
  params ? `${key}:${JSON.stringify(params)}` : key

const brief = (id: string, backgroundImages: ItemBrief['backgroundImages']): ItemBrief => ({
  id,
  name: `组件 ${id}`,
  iconUrl: '',
  backgroundImages,
  typeName: 'AddOn',
  status: 'online',
  priceType: 'free'
})

describe('appearanceChangeOf', () => {
  it('解析轮播图、首页轮播推广图与视频封面菜单键', () => {
    expect(appearanceChangeOf('background:platform:100:slot:1002')).toEqual({
      target: 'background',
      source: 'platform',
      componentId: '100',
      image: { kind: 'slot', slotId: 1002 }
    })
    expect(appearanceChangeOf('background:platform:100:banner')).toEqual({
      target: 'background',
      source: 'platform',
      componentId: '100',
      image: { kind: 'banner' }
    })
    expect(appearanceChangeOf('background:platform:100:video:0')).toEqual({
      target: 'background',
      source: 'platform',
      componentId: '100',
      image: { kind: 'video-cover', index: 0 }
    })
    expect(appearanceChangeOf('background:platform:100')).toEqual({
      target: 'background',
      source: 'platform',
      componentId: '100'
    })
    expect(appearanceChangeOf('cover:platform:100')).toEqual({
      target: 'cover',
      source: 'platform',
      componentId: '100'
    })
    expect(appearanceChangeOf('background:file')).toEqual({ target: 'background', source: 'file' })
    expect(appearanceChangeOf('background:platform-item:100')).toBeNull()
    expect(appearanceChangeOf('background:empty:100')).toBeNull()
    expect(appearanceChangeOf('background:platform:100:unknown')).toBeNull()
  })
})

describe('buildBackgroundOptions', () => {
  it('未关联组件时禁用平台图片入口', () => {
    const opts = buildBackgroundOptions([], { t, briefs: new Map(), loading: false })
    expect(opts[1]).toMatchObject({ key: 'background:platform', disabled: true })
  })

  it('单组件同时展示轮播图、分隔线、首页轮播推广图与视频封面；无图时显示空提示', () => {
    const withImages = buildBackgroundOptions(['100'], {
      t,
      briefs: new Map([
        [
          '100',
          brief('100', [
            { kind: 'slot', slotId: 1001, url: 'https://g79.gdl.netease.com/1.png' },
            { kind: 'slot', slotId: 1002, url: 'https://g79.gdl.netease.com/2.png' },
            { kind: 'banner', url: 'https://g79.gdl.netease.com/banner.png' },
            { kind: 'video-cover', index: 0, url: 'https://g79.gdl.netease.com/v.png' }
          ])
        ]
      ]),
      loading: false
    })
    const children =
      (withImages[1] as { children?: { key?: string; type?: string }[] }).children ?? []
    expect(children.map((c) => c.key)).toEqual([
      'background:platform:100:slot:1001',
      'background:platform:100:slot:1002',
      'background:extra-divider:100',
      'background:platform:100:banner',
      'background:platform:100:video:0'
    ])

    const onlyBanner = buildBackgroundOptions(['100'], {
      t,
      briefs: new Map([
        ['100', brief('100', [{ kind: 'banner', url: 'https://g79.gdl.netease.com/banner.png' }])]
      ]),
      loading: false
    })
    expect(
      ((onlyBanner[1] as { children?: { key?: string }[] }).children ?? []).map((c) => c.key)
    ).toEqual(['background:platform:100:banner'])

    const empty = buildBackgroundOptions(['100'], {
      t,
      briefs: new Map([['100', brief('100', [])]]),
      loading: false
    })
    expect((empty[1] as { children?: { key?: string; disabled?: boolean }[] }).children).toEqual([
      {
        key: 'background:empty:100',
        label: 'projects.appearance.noPlatformImages',
        disabled: true
      }
    ])
  })

  it('多组件时按组件分组再展开背景候选图', () => {
    const opts = buildBackgroundOptions(['100', '200'], {
      t,
      briefs: new Map([
        [
          '100',
          brief('100', [
            { kind: 'slot', slotId: 1001, url: 'https://g79.gdl.netease.com/1.png' },
            { kind: 'video-cover', index: 0, url: 'https://g79.gdl.netease.com/v1.png' }
          ])
        ],
        ['200', brief('200', [])]
      ]),
      loading: false
    })
    const groups = (opts[1] as { children?: { key?: string; children?: { key?: string }[] }[] })
      .children
    expect(groups?.map((g) => g.key)).toEqual([
      'background:platform-item:100',
      'background:platform-item:200'
    ])
    expect(groups?.[0]?.children?.map((c) => c.key)).toEqual([
      'background:platform:100:slot:1001',
      'background:extra-divider:100',
      'background:platform:100:video:0'
    ])
    expect(groups?.[1]?.children?.map((c) => c.key)).toEqual(['background:empty:200'])
  })
})
