/** studio_anim MCP 工具响应体积裁剪探针：draft_ops(compare) 剥离大 JSON blob 并保留字符统计。 */
import { isOk, ok } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { renderOutput } from '../define'
import {
  studioAnimDraftOps,
  studioAnimRenderPreviewClip,
  studioAnimRenderSheet
} from './studio-anim.tools'

describe('studio_anim MCP draft_ops(compare) Token 裁剪探针', () => {
  it('剥离 4 份多 KB JSON blob 并保留摘要与字符计数', async () => {
    const bigAnim = JSON.stringify({
      format_version: '1.8.0',
      animations: { 'animation.hero.slash': { animation_length: 1, padding: 'x'.repeat(4096) } }
    })
    const bigSidecar = JSON.stringify({ version: 1, padding: 'y'.repeat(2048) })
    const res = await studioAnimDraftOps.run(
      { tabId: 'tab_mcp_cmp', action: 'compare' },
      {
        call: async () =>
          ok({
            tabId: 'tab_mcp_cmp',
            hasDraft: true,
            draftId: 'dr_1',
            draftLabel: 'IK',
            createdAt: 1,
            baseChanged: false,
            targetSource: 'session_text',
            mountedFilePath: null,
            baseAnimText: bigAnim,
            draftAnimText: bigAnim,
            baseSidecarJson: bigSidecar,
            draftSidecarJson: bigSidecar,
            summary: {
              affectedClips: ['animation.hero.slash'],
              affectedBones: ['rightArm'],
              keyframeDelta: 1,
              trackDelta: 0,
              hasSidecarChanges: false
            },
            diffs: []
          }) as never
      }
    )

    expect(isOk(res)).toBe(true)
    if (isOk(res)) {
      const payload = res.value as Record<string, unknown>
      expect('baseAnimText' in payload).toBe(false)
      expect('draftAnimText' in payload).toBe(false)
      expect('baseSidecarJson' in payload).toBe(false)
      expect('draftSidecarJson' in payload).toBe(false)
      expect(payload['baseAnimChars']).toBe(bigAnim.length)
      expect(payload['draftAnimChars']).toBe(bigAnim.length)
      expect(payload['baseSidecarChars']).toBe(bigSidecar.length)
      expect(payload['draftSidecarChars']).toBe(bigSidecar.length)
    }
  })

  it('render_sheet (WebP) 与 render_preview_clip 剥离文本块中的大 base64 载荷并保留 mimeType 与 trailMetrics', async () => {
    const sheetRes = await studioAnimRenderSheet.run(
      { tabId: 'tab_mcp_cmp', outputFormat: 'webp' },
      {
        call: async () =>
          ok({
            tabId: 'tab_mcp_cmp',
            clipName: 'slash',
            target: 'draft',
            timestamps: [0],
            views: ['three_quarter'],
            pngBase64: 'V0VCUA==',
            imageBase64: 'V0VCUA==',
            mimeType: 'image/webp',
            width: 256,
            height: 256,
            cellCount: 1,
            diagnosticsByTime: [],
            summaryIssues: [],
            trailMetrics: [
              {
                target: 'prop:sword:tip',
                peakSpeedPxPerSec: 40,
                peakSpeedTimeSec: 0.3,
                arcLengthPx: 20
              }
            ]
          }) as never
      }
    )
    const renderedSheet = renderOutput(sheetRes)
    expect(renderedSheet.content[0]).toEqual({
      type: 'image',
      data: 'V0VCUA==',
      mimeType: 'image/webp'
    })
    const sheetMeta = JSON.parse(
      (renderedSheet.content[1] as { readonly text: string }).text
    ) as Record<string, unknown>
    expect('pngBase64' in sheetMeta).toBe(false)
    expect('imageBase64' in sheetMeta).toBe(false)
    expect(sheetMeta['trailMetrics']).toHaveLength(1)

    const clipRes = await studioAnimRenderPreviewClip.run(
      { tabId: 'tab_mcp_cmp', format: 'apng' },
      {
        call: async () =>
          ok({
            tabId: 'tab_mcp_cmp',
            clipName: 'slash',
            target: 'draft',
            view: 'three_quarter',
            format: 'apng',
            mimeType: 'image/png',
            dataBase64: 'iVBORw0KGgo=',
            byteLength: 512,
            width: 256,
            height: 256,
            frameCount: 12,
            fps: 12,
            playbackSpeed: '0.25x',
            durationSec: 4,
            startTimeSec: 0,
            endTimeSec: 1
          }) as never
      }
    )
    const renderedClip = renderOutput(clipRes)
    expect(renderedClip.content[0]).toEqual({
      type: 'image',
      data: 'iVBORw0KGgo=',
      mimeType: 'image/png'
    })
    const clipMeta = JSON.parse(
      (renderedClip.content[1] as { readonly text: string }).text
    ) as Record<string, unknown>
    expect('dataBase64' in clipMeta).toBe(false)
    expect(clipMeta['byteLength']).toBe(512)
  })
})
