/** 3D 速度热力轨迹、刀尖追踪、Contact Sheet WebP/轨迹、Preview Clip GIF/APNG 与 RPC 挂件竞态单元测试。 */
import {
  buildBuiltinPropPresetDocument,
  buildProceduralPlayerRigDocument,
  getFormatProfile,
  type AnimationClip
} from '@workbench/mc-model-anim-engine'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

vi.mock('../../../../../composables/use-request', () => ({
  useRequest: () => ({
    run: async <T>(fn: () => Promise<{ kind: 'ok'; value: T } | { kind: string }>) => {
      const res = await fn()
      return res.kind === 'ok' ? (res as { kind: 'ok'; value: T }).value : null
    }
  })
}))
import { resolveRpcTabScene } from '../composables/session/model-anim-rpc-context'
import { useRigAttachments } from '../composables/rig/use-rig-attachments'
import {
  buildMotionTrailTubeGeometry,
  buildOffscreenMotionTrailsGroup,
  sampleSpeedHeatmapColor
} from '../viewport/motion-trail/motion-trail-tube'
import { createMotionTrailOverlay } from '../viewport/motion-trail/motion-trail-overlay'
import { renderContactSheetPng } from './contact-sheet'
import { GpuTextureCache } from './gpu-texture-cache'
import { planPreviewClipSchedule, renderPreviewClip } from './preview-clip'
import type { ExtendedWebGLRendererHost } from './webgl-renderer-host'

function createMockWebGLRenderer() {
  const seenTargets: THREE.WebGLRenderTarget[] = []
  const disposeCounts: number[] = []
  const renderer = {
    domElement: {} as HTMLCanvasElement,
    getRenderTarget: () => null,
    getScissorTest: () => false,
    getClearColor: (c: THREE.Color) => c.setHex(0),
    getClearAlpha: () => 1,
    getViewport: (v: THREE.Vector4) => v.set(0, 0, 128, 128),
    getScissor: (v: THREE.Vector4) => v.set(0, 0, 128, 128),
    setRenderTarget: vi.fn((t: THREE.WebGLRenderTarget | null) => {
      if (t && !seenTargets.includes(t)) {
        const idx = seenTargets.length
        seenTargets.push(t)
        disposeCounts.push(0)
        const origDispose = t.dispose.bind(t)
        t.dispose = () => {
          disposeCounts[idx] = (disposeCounts[idx] ?? 0) + 1
          origDispose()
        }
      }
    }),
    setClearColor: vi.fn(),
    setScissorTest: vi.fn(),
    setViewport: vi.fn(),
    setScissor: vi.fn(),
    setPixelRatio: vi.fn(),
    setSize: vi.fn(),
    clear: vi.fn(),
    render: vi.fn(),
    readRenderTargetPixels: vi.fn(
      (
        _t: THREE.WebGLRenderTarget,
        _x: number,
        _y: number,
        _w: number,
        _h: number,
        buf: Uint8Array
      ) => {
        buf.fill(180)
      }
    ),
    dispose: vi.fn()
  } as unknown as THREE.WebGLRenderer
  return { renderer, seenTargets, disposeCounts }
}

const slashClip: AnimationClip = {
  id: 'clip_slash',
  name: 'animation.hero.slash',
  loop: 'once',
  override: false,
  length: 0.8,
  snapping: 24,
  tracks: [
    {
      boneName: 'rightArm',
      channel: 'rotation',
      keyframes: [
        {
          id: 'k0',
          time: 0,
          interpolation: 'linear',
          uniform: false,
          dataPoints: [{ pre: [-90, 0, 0] }]
        },
        {
          id: 'k1',
          time: 0.4,
          interpolation: 'linear',
          uniform: false,
          dataPoints: [{ pre: [45, 0, 0] }]
        },
        {
          id: 'k2',
          time: 0.8,
          interpolation: 'linear',
          uniform: false,
          dataPoints: [{ pre: [60, 0, 0] }]
        }
      ]
    }
  ],
  effects: []
}

describe('motion-trail-tube & speed heatmap', () => {
  it('速度热力色阶 0/0.5/1 对应蓝/金/红，并生成 4 棱 3D Tube 顶点着色几何', () => {
    const low = sampleSpeedHeatmapColor(0)
    const mid = sampleSpeedHeatmapColor(0.5)
    const high = sampleSpeedHeatmapColor(1)
    expect(low[2]).toBeGreaterThan(low[0])
    expect(mid[0]).toBeGreaterThan(0.9)
    expect(mid[1]).toBeGreaterThan(0.7)
    expect(high[0]).toBeGreaterThan(high[2])

    const built = buildMotionTrailTubeGeometry({
      target: 'rightArm',
      samples: [
        { time: 0, worldPos: [0, 0, 0] },
        { time: 0.5, worldPos: [0, 10, 0] },
        { time: 1, worldPos: [10, 10, 0] }
      ],
      colorMode: 'speed_heatmap'
    })
    expect(built.geometry.getAttribute('position')?.count).toBe(12)
    expect(built.geometry.getAttribute('color')?.count).toBe(12)
    expect(built.metric.arcLengthPx).toBeCloseTo(20, 3)
    expect(built.metric.peakSpeedPxPerSec).toBeGreaterThan(0)
    built.geometry.dispose()
  })

  it('支持骨骼与 prop:<id>:tip 轨迹采样，且 scale 联动增大刀尖弧长', () => {
    const steve = buildProceduralPlayerRigDocument('steve')
    const sword = buildBuiltinPropPresetDocument('mc_sword')
    const baseAtt = {
      id: 'sword_1',
      name: sword.name,
      sourceKind: 'builtin_preset' as const,
      filePath: '',
      relativePath: '',
      builtinPreset: 'mc_sword' as const,
      targetBone: 'rightItem',
      offset: [0, 0, 0] as [number, number, number],
      rotationDeg: [0, 0, 0] as [number, number, number],
      scale: [1, 1, 1] as [number, number, number],
      visible: true,
      doc: sword.doc
    }
    const g1 = buildOffscreenMotionTrailsGroup({
      doc: steve,
      clip: slashClip,
      specs: [{ target: 'prop:sword_1:tip', colorMode: 'speed_heatmap' }],
      attachments: [baseAtt]
    })
    const g2 = buildOffscreenMotionTrailsGroup({
      doc: steve,
      clip: slashClip,
      specs: [{ target: 'prop:sword_1:tip', colorMode: 'speed_heatmap' }],
      attachments: [{ ...baseAtt, scale: [2, 2, 2] }]
    })
    expect(g1.metrics).toHaveLength(1)
    expect(g1.metrics[0]?.arcLengthPx).toBeGreaterThan(10)
    expect(g2.metrics[0]?.arcLengthPx ?? 0).toBeGreaterThan(g1.metrics[0]?.arcLengthPx ?? 0)
    g1.dispose()
    g2.dispose()
  })

  it('MotionTrailOverlay 切换 colorMode 时重建 3D Tube 并满足 renderOrder/depthTest', () => {
    const steve = buildProceduralPlayerRigDocument('steve')
    const overlay = createMotionTrailOverlay()
    overlay.sync({
      doc: steve,
      clip: slashClip,
      selectedNodeIds: ['bone:rightItem'],
      poseEpoch: 1,
      config: { enabled: true, colorMode: 'solid' }
    })
    expect(overlay.getStats().rebuildCount).toBe(1)
    overlay.sync({
      doc: steve,
      clip: slashClip,
      selectedNodeIds: ['bone:rightItem'],
      poseEpoch: 1,
      config: { enabled: true, colorMode: 'speed_heatmap' }
    })
    expect(overlay.getStats().rebuildCount).toBe(2)
    let tubeMeshCount = 0
    overlay.root.traverse((o) => {
      if (o instanceof THREE.Mesh && o.geometry.getAttribute('color')) {
        tubeMeshCount += 1
        expect(o.renderOrder).toBe(10)
        expect((o.material as THREE.Material).depthTest).toBe(true)
      }
    })
    expect(tubeMeshCount).toBe(1)
    overlay.dispose()
  })
})

describe('Contact Sheet 轨迹/WebP 回退与 Preview Clip GIF/APNG 导出', () => {
  it('renderContactSheetPng 支持 motionTrails 返回 trailMetrics，无 DOM 时 WebP 自动回退 PNG', async () => {
    const steve = buildProceduralPlayerRigDocument('steve')
    const mock = createMockWebGLRenderer()
    const out = await renderContactSheetPng({
      renderer: mock.renderer,
      doc: steve,
      liveClip: slashClip,
      draftClip: null,
      targetMode: 'live',
      timestamps: [0, 0.4],
      views: ['three_quarter'],
      cellWidth: 128,
      cellHeight: 128,
      showGuides: true,
      outputFormat: 'webp',
      motionTrails: [{ target: 'rightItem', colorMode: 'speed_heatmap' }]
    })
    expect(out.mimeType).toBe('image/png')
    expect(out.imageBase64).toBe(out.pngBase64)
    expect(out.trailMetrics).toHaveLength(1)
    expect(out.trailMetrics?.[0]?.arcLengthPx).toBeGreaterThan(5)
    expect(mock.disposeCounts[0]).toBe(1)
  })

  it('planPreviewClipSchedule 遵守 0.25x/0.5x/1x 倍速与 <=48 帧上限', () => {
    const slow = planPreviewClipSchedule({
      startTimeSec: 0,
      endTimeSec: 1,
      playbackSpeed: '0.25x',
      fps: 24,
      maxFrames: 48
    })
    expect(slow.durationSec).toBe(4)
    expect(slow.timestamps.length).toBe(48)

    const half = planPreviewClipSchedule({
      startTimeSec: 0,
      endTimeSec: 0.5,
      playbackSpeed: '0.5x',
      fps: 12,
      maxFrames: 24
    })
    expect(half.durationSec).toBe(1)
    expect(half.timestamps.length).toBe(12)
  })

  it('renderPreviewClip 正确编码 GIF89a 与 APNG 动图并释放 FBO', async () => {
    const steve = buildProceduralPlayerRigDocument('steve')
    const mock = createMockWebGLRenderer()
    const gifRes = await renderPreviewClip({
      renderer: mock.renderer,
      doc: steve,
      liveClip: slashClip,
      draftClip: null,
      targetMode: 'live',
      view: 'three_quarter',
      format: 'gif',
      playbackSpeed: '0.5x',
      fps: 8,
      maxFrames: 8,
      width: 128,
      height: 128,
      startTimeSec: 0,
      endTimeSec: 0.8,
      showGuides: true,
      motionTrails: [{ target: 'rightItem', colorMode: 'speed_heatmap' }]
    })
    expect(gifRes.mimeType).toBe('image/gif')
    expect(gifRes.frameCount).toBe(8)
    expect(atob(gifRes.dataBase64).startsWith('GIF89a')).toBe(true)
    expect(gifRes.trailMetrics?.[0]?.arcLengthPx).toBeGreaterThan(5)
    expect(mock.disposeCounts[0]).toBe(1)

    const apngRes = await renderPreviewClip({
      renderer: mock.renderer,
      doc: steve,
      liveClip: slashClip,
      draftClip: null,
      targetMode: 'live',
      view: 'side',
      format: 'apng',
      playbackSpeed: '1x',
      fps: 8,
      maxFrames: 6,
      width: 128,
      height: 128,
      startTimeSec: 0,
      endTimeSec: 0.8,
      showGuides: false
    })
    expect(apngRes.mimeType).toBe('image/png')
    expect(apngRes.frameCount).toBe(6)
    expect(atob(apngRes.dataBase64).includes('acTL')).toBe(true)
    expect(mock.disposeCounts[1]).toBe(1)
  })
})

describe('resolveRpcTabScene 竞态修复与 useRigAttachments 预设接口', () => {
  it('活动标签页忽略 attachmentSpecs 竞态已修复，且无 projectId 时可构建内置武器与简易盒', async () => {
    const steve = buildProceduralPlayerRigDocument('steve')
    const textureCache = new GpuTextureCache()
    const webglHost = { textureCache } as unknown as ExtendedWebGLRendererHost
    const activeContext = {
      tabId: 'tab_1',
      doc: steve,
      sourceDoc: steve,
      profile: getFormatProfile('bedrock_entity'),
      threeTextures: new Map<string, THREE.Texture>(),
      pixelDataMap: new Map(),
      rigMeta: null,
      attachments: []
    }
    const sceneWithProps = await resolveRpcTabScene({
      tabId: 'tab_1',
      projectId: null,
      webglHost,
      activeContext,
      sidecarJson: null,
      previewModel: null,
      attachmentSpecs: [
        {
          id: 'p_sword',
          sourceKind: 'builtin_preset',
          builtinPreset: 'mc_sword',
          targetBone: 'rightItem',
          offset: [0, 0, 0],
          rotationDeg: [0, 0, 0],
          scale: [1.5, 1.5, 1.5]
        },
        {
          id: 'p_box',
          sourceKind: 'primitive_box',
          primitiveBox: { size: [2, 16, 2], tipMarker: true },
          targetBone: 'leftItem',
          offset: [0, 0, 0],
          rotationDeg: [0, 0, 0],
          scale: [1, 1, 1]
        }
      ]
    })
    expect(sceneWithProps.attachments).toHaveLength(2)
    expect(sceneWithProps.attachments[0]?.sourceKind).toBe('builtin_preset')
    expect(sceneWithProps.attachments[0]?.scale).toEqual([1.5, 1.5, 1.5])
    expect(sceneWithProps.attachments[1]?.sourceKind).toBe('primitive_box')

    const sceneRemoved = await resolveRpcTabScene({
      tabId: 'tab_1',
      projectId: null,
      webglHost,
      activeContext: { ...activeContext, attachments: sceneWithProps.attachments },
      sidecarJson: null,
      previewModel: null,
      attachmentSpecs: []
    })
    expect(sceneRemoved.attachments).toHaveLength(0)
    textureCache.dispose()
  })

  it('useRigAttachments 支持一键挂载内置预设与简易盒，盾牌默认 leftItem，支持更新 primitiveBox', () => {
    const steve = buildProceduralPlayerRigDocument('steve')
    const textureCache = new GpuTextureCache()
    const rig = useRigAttachments({
      projectId: ref<string | null>(null),
      hostRelativePath: ref<string | null>(null),
      windowId: () => null,
      textureCache,
      hostDoc: ref(steve),
      projectFiles: ref([])
    })
    const shield = rig.addBuiltinPresetAttachment('mc_shield')
    expect(shield.targetBone).toBe('leftItem')
    const sword = rig.addBuiltinPresetAttachment('mc_sword')
    expect(sword.targetBone).toBe('rightItem')
    const box = rig.addPrimitiveBoxAttachment({ size: [2, 16, 2], tipMarker: true })
    expect(box.targetBone).toBe('rightItem')
    const prevDoc = box.doc
    rig.updateAttachment(box.id, { primitiveBox: { size: [4, 20, 4], tipMarker: false } })
    const updated = rig.attachments.value.find((a) => a.id === box.id)
    expect(updated?.doc).not.toBe(prevDoc)
    expect(updated?.name).toBe('Box 4x20x4')
    textureCache.dispose()
  })
})
