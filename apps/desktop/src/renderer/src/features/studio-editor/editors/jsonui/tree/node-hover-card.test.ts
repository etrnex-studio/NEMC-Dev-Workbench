import { nextTick, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import type {
  JsonUiNodePreviewView,
  JsonUiSceneNode,
  JsonUiSceneView
} from '../../../../../../../shared/dto/studio-editor'
import { studioEditorApi } from '../../../studio-editor-api'
import {
  clampPopoverPosition,
  computeIsolatedPreviewLayout,
  createNodePreviewHost,
  findSceneNodeForTreePath,
  formatTailPath,
  formatTextureTail
} from './node-hover-card'

function makeNode(path: string, rect: readonly [number, number, number, number]): JsonUiSceneNode {
  return {
    id: `${path}#0`,
    path,
    parentPath: null,
    name: path.split('/').at(-1) ?? 'node',
    type: 'image',
    rect,
    clip: null,
    layer: 2,
    anchorFrom: 'top_left',
    anchorTo: 'top_left',
    offset: [0, 0],
    visible: true,
    inheritedFrom: ''
  }
}

describe('node-hover-card', () => {
  it('resolves exact and suffix scene nodes by tree path', () => {
    const nodes = [makeNode('/content/root_panel/bg/main/band', [10, 20, 87, 10])]
    expect(findSceneNodeForTreePath('/content/root_panel/bg/main/band', nodes)?.rect).toEqual([
      10, 20, 87, 10
    ])
    expect(findSceneNodeForTreePath('/main/band', nodes)?.name).toBe('band')
    expect(findSceneNodeForTreePath('/missing', nodes)).toBeNull()
  })

  it('computes centered aspect-fit layout with max zoom clamp for isolated node bounds', () => {
    expect(computeIsolatedPreviewLayout(null, [248, 136])).toBeNull()
    expect(computeIsolatedPreviewLayout([0, 0, 0, 10], [248, 136])).toBeNull()

    const tiny = computeIsolatedPreviewLayout([10, 20, 12, 12], [248, 136])
    expect(tiny).not.toBeNull()
    expect(tiny!.logicalScale).toBeLessThanOrEqual(5.05)
    expect(tiny!.drawRect[0]).toBeGreaterThan(0)
    expect(tiny!.drawRect[1]).toBeGreaterThan(0)

    const wide = computeIsolatedPreviewLayout([0, 0, 180, 24], [248, 136])
    expect(wide).not.toBeNull()
    expect(wide!.drawRect[2]).toBeLessThanOrEqual(248)
    expect(wide!.drawRect[3]).toBeLessThanOrEqual(136)
  })

  it('flips floating info card to the left when docked near right edge and clamps vertically', () => {
    const rightSide = clampPopoverPosition({
      anchor: { left: 10, right: 240, top: 690, bottom: 716 },
      cardSize: [264, 224],
      viewport: [1280, 720]
    })
    expect(rightSide.left).toBe(252)
    expect(rightSide.top + 224).toBeLessThanOrEqual(710)

    const flippedLeft = clampPopoverPosition({
      anchor: { left: 1040, right: 1260, top: 100, bottom: 132 },
      cardSize: [264, 224],
      viewport: [1280, 720]
    })
    expect(flippedLeft.left).toBe(1040 - 12 - 264)
  })

  it('truncates ultra-long node paths and texture paths cleanly', () => {
    const longPath = '/content/root_panel/bg/main/right_deck_cards/band_card/baseband_img'
    expect(formatTailPath(longPath)).toBe('…/band_card/baseband_img')
    expect(formatTailPath('/main/title')).toBe('/main/title')
    expect(formatTextureTail('textures/demo_mod/devices/sample_gauge_8_all')).toBe(
      'devices/sample_gauge_8_all'
    )
    expect(
      formatTextureTail('textures/demo_mod/devices/ultra_long_sample_gauge_texture_variant_8')
    ).toMatch(/^…/)
    expect(formatTextureTail('textures/ui/panel_bg')).toBe('ui/panel_bg')
  })

  it('drops stale async preview responses after scene changes without poisoning cache', async () => {
    const scene = ref<JsonUiSceneView | null>(null)
    let resolveFirst!: (v: { readonly kind: 'ok'; readonly value: JsonUiNodePreviewView }) => void
    const firstPromise = new Promise<{
      readonly kind: 'ok'
      readonly value: JsonUiNodePreviewView
    }>((r) => {
      resolveFirst = r
    })
    const previewView = (refName: string): JsonUiNodePreviewView => ({
      nodePath: '/panel/btn',
      ref: refName,
      width: 100,
      height: 40,
      bounds: [0, 0, 100, 40],
      sceneNode: null,
      labels: [],
      drawOps: []
    })
    const spy = vi
      .spyOn(studioEditorApi, 'previewJsonUiNode')
      .mockReturnValueOnce(firstPromise)
      .mockResolvedValueOnce({ kind: 'ok', value: previewView('scene_v2') })

    const host = createNodePreviewHost({
      scene,
      renderQuery: () => ({ tabId: 'tab_1' }),
      fonts: {
        provider: { resolveFontStack: () => 'sans-serif', getGlyphSheet: () => null },
        fontVersion: ref(0),
        ensureGlyphPagesForLabels: async () => undefined
      },
      textures: {
        provider: { getTexture: () => null, hasAll: () => true },
        textureVersion: ref(0),
        ensureTexturesForDrawOps: async () => undefined
      }
    })

    const req1 = host.fetchPreview('/panel/btn')
    scene.value = { tabId: 'tab_1', ref: 'scene_v2' } as unknown as JsonUiSceneView
    await nextTick()
    resolveFirst({ kind: 'ok', value: previewView('scene_v1_stale') })
    expect(await req1).toBeNull()

    const req2 = await host.fetchPreview('/panel/btn')
    expect(req2?.ref).toBe('scene_v2')
    expect(spy).toHaveBeenCalledTimes(2)
    spy.mockRestore()
  })
})
